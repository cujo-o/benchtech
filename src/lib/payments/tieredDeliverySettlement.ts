import { getAdminDb } from '@/lib/supabase/admin'
import { getPlatformPolicyConfig } from '@/lib/platformSettings'
import {
  computeSellerReputation,
  invalidateSellerReputationCache,
  type SellerTrustTier,
} from '@/lib/reputation/engine'
import { sendOrderStatusNotificationEmail } from '@/lib/notifications/orderEmail'

/**
 * Automatically offsets any pending post-payout refund clawback debt owed by a seller
 * before crediting new settlement proceeds to `profiles.available_payout`.
 */
export async function offsetPendingSellerClawbacks(params: {
  sellerId: string
  grossCreditAmount: number
  sourceOrderId: string
  sourceOrderNumber: string
  actorId: string
}): Promise<{ netCreditAmount: number; totalOffsetApplied: number }> {
  const gross = Math.max(0, Math.round(Number(params.grossCreditAmount || 0)))
  if (gross <= 0 || !params.sellerId) {
    return { netCreditAmount: gross, totalOffsetApplied: 0 }
  }

  const adminDb = getAdminDb()
  const nowIso = new Date().toISOString()

  const { data: pendingClawbacks } = await adminDb
    .from('audit_events')
    .select('id, target_id, result, metadata, created_at')
    .eq('action', 'post_payout_refund_clawback')
    .eq('result', 'recovery_pending')
    .filter('metadata->>seller_id', 'eq', params.sellerId)
    .order('created_at', { ascending: true })
    .limit(20)

  if (!pendingClawbacks || pendingClawbacks.length === 0) {
    return { netCreditAmount: gross, totalOffsetApplied: 0 }
  }

  let remainingCredit = gross
  let totalOffsetApplied = 0

  for (const cb of pendingClawbacks) {
    if (remainingCredit <= 0) break
    const meta = (cb.metadata || {}) as Record<string, unknown>
    const owed = Math.max(0, Math.round(Number(meta.remaining_recovery_owed || 0)))
    if (owed <= 0) continue

    const applied = Math.min(remainingCredit, owed)
    const nextOwed = owed - applied
    const prevOffset = Math.max(0, Math.round(Number(meta.offset_from_available || 0)))

    await adminDb
      .from('audit_events')
      .update({
        result: nextOwed === 0 ? 'offset_recovered' : 'recovery_pending',
        metadata: {
          ...meta,
          offset_from_available: prevOffset + applied,
          remaining_recovery_owed: nextOwed,
          last_auto_offset_order: params.sourceOrderNumber,
          last_auto_offset_at: nowIso,
        },
      })
      .eq('id', cb.id)

    remainingCredit -= applied
    totalOffsetApplied += applied
  }

  if (totalOffsetApplied > 0) {
    await adminDb.from('audit_events').insert({
      actor_id: params.actorId,
      action: 'clawback_auto_offset_applied',
      target_type: 'order',
      target_id: params.sourceOrderId,
      result: 'offset_applied',
      metadata: {
        seller_id: params.sellerId,
        source_order_number: params.sourceOrderNumber,
        gross_credit: gross,
        offset_applied: totalOffsetApplied,
        net_credited_to_wallet: remainingCredit,
        applied_at: nowIso,
      },
    })
  }

  return {
    netCreditAmount: remainingCredit,
    totalOffsetApplied,
  }
}

export interface TieredDeliverySettlementParams {
  orderId: string
  actorId: string
  verifiedBy: 'courier_otp' | 'buyer_confirm' | 'admin_override'
  courierId?: string | null
  courierName?: string | null
  courierPhone?: string | null
  deliveryPhotoUrl?: string | null
  recipientSignature?: string | null
  otpVerified?: boolean
  proofMethod?: string | null
  partnerEarning?: number
  deliveryFee?: number
  splitPercent?: number
}

export interface TieredDeliverySettlementResult {
  alreadyVerified: boolean
  sellerTier: SellerTrustTier
  immediatePercent: number
  immediateReleaseAmount: number
  clawbackOffsetApplied: number
  heldRemainingAmount: number
  protectionDays: number
  protectionEnds: string
}

/**
 * Shared atomic verified-delivery settlement engine used by ALL 3 verification paths:
 *  1. Courier OTP Handover (`verifyDeliveryHandoverAction`)
 *  2. Buyer Direct Receipt Confirmation (`confirmOrderDelivery`)
 *  3. Admin Delivery Verification (`adminVerifyOrderDelivery`)
 *
 * Applies official T1 / T2 / T3 payment rules (NO T0, NO rolling reserves):
 *  - T1: 0% immediate, 100% after 72-hour Buyer Protection window
 *  - T2: 50% immediate on verified delivery, 50% after 72-hour Buyer Protection window
 *  - T3: 100% immediate on verified delivery (buyer keeps full 72-hour dispute right)
 *
 * Atomic `.neq('delivery_status', 'verified')` guard prevents double-crediting even
 * under concurrent calls, and pending post-payout clawbacks are auto-offset first.
 */
export async function applyTieredDeliverySettlement(
  params: TieredDeliverySettlementParams
): Promise<TieredDeliverySettlementResult> {
  const adminDb = getAdminDb()
  const [{ data: order }, policy] = await Promise.all([
    adminDb
      .from('orders')
      .select(
        'id, order_number, buyer_id, seller_id, seller_payout, delivery_status, protection_days, courier_id, courier_name, courier_phone'
      )
      .eq('id', params.orderId)
      .maybeSingle(),
    getPlatformPolicyConfig(),
  ])

  const now = new Date()
  const nowIso = now.toISOString()
  const protectionDays = Number(
    order?.protection_days || policy.buyerProtectionDays || 3
  )
  const protectionEnds = new Date(
    now.getTime() + protectionDays * 24 * 60 * 60 * 1000
  ).toISOString()

  if (!order || order.delivery_status === 'verified') {
    return {
      alreadyVerified: true,
      sellerTier: 'T1',
      immediatePercent: 0,
      immediateReleaseAmount: 0,
      clawbackOffsetApplied: 0,
      heldRemainingAmount: 0,
      protectionDays,
      protectionEnds,
    }
  }

  const sellerRep = order.seller_id
    ? await computeSellerReputation(order.seller_id, { bypassCache: true }).catch(() => null)
    : null
  const sellerTier: SellerTrustTier = sellerRep?.tier || 'T1'
  const immediatePct = sellerRep?.tierDef.immediatePercent ?? 0
  const totalSellerPayout = Math.max(0, Number(order.seller_payout || 0))
  const immediateReleaseAmount = Math.round(
    (totalSellerPayout * immediatePct) / 100
  )
  const heldRemainingAmount = Math.max(
    0,
    totalSellerPayout - immediateReleaseAmount
  )
  const nextPayoutStatus = immediatePct >= 100 ? 'paid' : 'on_hold'

  const orderUpdate: Record<string, unknown> = {
    delivery_status: 'verified',
    order_status: 'delivered',
    payout_status: nextPayoutStatus,
    early_payout_eligible: immediatePct > 0,
    early_payout_claimed: immediatePct > 0,
    early_payout_percentage: immediatePct,
    delivered_at: nowIso,
    delivery_verified_at: nowIso,
    protection_days: protectionDays,
    protection_ends_at: protectionEnds,
    updated_at: nowIso,
  }
  if (params.courierId !== undefined) {
    orderUpdate.courier_id = params.courierId || order.courier_id || null
  }
  if (params.courierName !== undefined) {
    orderUpdate.courier_name = params.courierName || order.courier_name || null
  }
  if (params.courierPhone !== undefined) {
    orderUpdate.courier_phone = params.courierPhone || order.courier_phone || null
  }

  // Conditional atomic update: only succeeds once even across concurrent confirmation paths
  const { data: claimed } = await adminDb
    .from('orders')
    .update(orderUpdate)
    .eq('id', params.orderId)
    .or('delivery_status.is.null,delivery_status.neq.verified')
    .select('id, order_number, buyer_id, seller_id, seller_payout')
    .maybeSingle()

  if (!claimed) {
    return {
      alreadyVerified: true,
      sellerTier,
      immediatePercent: immediatePct,
      immediateReleaseAmount: 0,
      clawbackOffsetApplied: 0,
      heldRemainingAmount: 0,
      protectionDays,
      protectionEnds,
    }
  }

  const orderRef =
    claimed.order_number || `SB-${claimed.id.slice(0, 8).toUpperCase()}`
  const deliveryRef = `DL-${claimed.id.replace(/-/g, '').slice(0, 6).toUpperCase()}`

  let clawbackOffsetApplied = 0
  let netCreditedToWallet = 0

  if (claimed.seller_id) {
    if (immediateReleaseAmount > 0) {
      const offsetRes = await offsetPendingSellerClawbacks({
        sellerId: claimed.seller_id,
        grossCreditAmount: immediateReleaseAmount,
        sourceOrderId: claimed.id,
        sourceOrderNumber: orderRef,
        actorId: params.actorId,
      })
      clawbackOffsetApplied = offsetRes.totalOffsetApplied
      netCreditedToWallet = offsetRes.netCreditAmount
    }

    const { data: sellerProf } = await adminDb
      .from('profiles')
      .select('available_payout')
      .eq('id', claimed.seller_id)
      .maybeSingle()

    const profUpdates: Record<string, unknown> = { updated_at: nowIso }
    if (sellerRep) {
      profUpdates.trust_score = sellerRep.score
    }
    if (netCreditedToWallet > 0) {
      profUpdates.available_payout =
        Number(sellerProf?.available_payout || 0) + netCreditedToWallet
    }
    await adminDb.from('profiles').update(profUpdates).eq('id', claimed.seller_id)
    invalidateSellerReputationCache(claimed.seller_id)
  }

  const auditRows: Array<Record<string, unknown>> = [
    ...(params.verifiedBy === 'courier_otp'
      ? [
          {
            actor_id: params.actorId,
            action: 'DELIVERY_PROOF_SUBMITTED',
            target_type: 'order',
            target_id: claimed.id,
            result: 'submitted',
            metadata: {
              delivery_ref: deliveryRef,
              proof_method: params.proofMethod || 'otp',
              otp_verified: Boolean(params.otpVerified),
              delivery_photo_url: params.deliveryPhotoUrl || null,
              recipient_signature: params.recipientSignature || null,
              courier_name: params.courierName || null,
              submitted_at: nowIso,
            },
          },
        ]
      : []),
    {
      actor_id: params.actorId,
      action:
        params.verifiedBy === 'courier_otp'
          ? 'courier_verified_delivery_handover'
          : params.verifiedBy === 'admin_override'
          ? 'admin_verified_order_delivery'
          : 'DELIVERY_VERIFIED',
      target_type: 'order',
      target_id: claimed.id,
      result: 'verified',
      metadata: {
        event: 'DELIVERY_VERIFIED',
        verified_by: params.verifiedBy,
        delivery_ref: deliveryRef,
        courier_id: params.courierId || order.courier_id || null,
        courier_name: params.courierName || order.courier_name || null,
        courier_phone: params.courierPhone || order.courier_phone || null,
        delivery_photo_url: params.deliveryPhotoUrl || null,
        recipient_signature: params.recipientSignature || null,
        protection_days: protectionDays,
        protection_ends_at: protectionEnds,
        seller_tier: sellerTier,
        immediate_release_percent: immediatePct,
        immediate_release_amount: immediateReleaseAmount,
        clawback_offset_applied: clawbackOffsetApplied,
        held_remaining_amount: heldRemainingAmount,
      },
    },
    {
      actor_id: params.actorId,
      action: 'BUYER_PROTECTION_STARTED',
      target_type: 'order',
      target_id: claimed.id,
      result: 'active',
      metadata: {
        protection_days: protectionDays,
        protection_ends_at: protectionEnds,
      },
    },
  ]

  if (immediateReleaseAmount > 0 && claimed.seller_id) {
    auditRows.push({
      actor_id: claimed.seller_id,
      action:
        immediatePct >= 100
          ? 'tier_immediate_payout_released'
          : 'tier_partial_payout_released',
      target_type: 'order',
      target_id: claimed.id,
      result: immediatePct >= 100 ? 'paid' : 'partial_50_paid',
      metadata: {
        order_number: orderRef,
        seller_tier: sellerTier,
        immediate_percent: immediatePct,
        immediate_amount: immediateReleaseAmount,
        clawback_offset_applied: clawbackOffsetApplied,
        net_credited_to_wallet: netCreditedToWallet,
        held_remaining_amount: heldRemainingAmount,
        verified_by: params.verifiedBy,
        released_at: nowIso,
      },
    })
  }

  if ((params.partnerEarning || 0) > 0 && params.courierId) {
    auditRows.push({
      actor_id: params.courierId,
      action: 'delivery_partner_earning_payable',
      target_type: 'delivery_earning',
      target_id: claimed.id,
      result: 'payable',
      metadata: {
        order_id: claimed.id,
        order_number: orderRef,
        delivery_ref: deliveryRef,
        courier_id: params.courierId,
        courier_name: params.courierName || 'Authorized Deliverer',
        delivery_fee_total: params.deliveryFee || 0,
        split_percent: params.splitPercent || 85,
        earning_amount: params.partnerEarning,
        decoupled_from_buyer_protection: true,
        earned_at: nowIso,
      },
    })
  }

  await adminDb.from('audit_events').insert(auditRows)

  const protectionHours = protectionDays * 24
  await Promise.all([
    claimed.buyer_id
      ? sendOrderStatusNotificationEmail({
          recipientUserId: claimed.buyer_id,
          orderId: claimed.id,
          orderNumber: orderRef,
          event: 'delivery_verified_buyer',
          subject: `Delivery Verified for Order ${orderRef} — ${protectionHours}-Hour Protection Active`,
          headline: 'Delivery Handover Verified',
          summary: `Your delivery has been confirmed. Your ${protectionHours}-hour Buyer Protection inspection window is now active—verify all hardware specs and open a complaint before it closes if anything does not match.`,
          ctaPath: `/orders/${claimed.id}`,
          ctaLabel: 'View Order & Protection Window',
          details: [
            { label: 'Protection Window', value: `${protectionHours} hours` },
            {
              label: 'Window Closes',
              value: new Date(protectionEnds).toLocaleString('en-NG'),
            },
          ],
        })
      : Promise.resolve(),
    claimed.seller_id
      ? sendOrderStatusNotificationEmail({
          recipientUserId: claimed.seller_id,
          orderId: claimed.id,
          orderNumber: orderRef,
          event: 'delivery_verified_seller',
          subject:
            immediatePct >= 100
              ? `Handover Verified (${sellerTier}) — ₦${immediateReleaseAmount.toLocaleString()} Released`
              : immediatePct === 50
              ? `Handover Verified (${sellerTier}) — 50% Released, 50% in ${protectionHours}h Hold`
              : `Handover Verified (${sellerTier}) — ${protectionHours}h Buyer Protection Hold Started`,
          headline: 'Buyer Handover Confirmed',
          summary:
            immediatePct >= 100
              ? `Delivery of order ${orderRef} is verified. As a ${sellerRep?.tierDef.fullLabel || 'T3 – Trusted Seller'}, 100% (₦${immediateReleaseAmount.toLocaleString()}) has been settled${clawbackOffsetApplied > 0 ? ` (₦${clawbackOffsetApplied.toLocaleString()} applied to pending refund recovery, ₦${netCreditedToWallet.toLocaleString()} credited to Seller Wallet)` : ' to your Seller Wallet'}. Note: the buyer's ${protectionHours}-hour Buyer Protection period remains active.`
              : immediatePct === 50
              ? `Delivery of order ${orderRef} is verified. As a ${sellerRep?.tierDef.fullLabel || 'T2 – Established Seller'}, 50% (₦${immediateReleaseAmount.toLocaleString()}) is released immediately${clawbackOffsetApplied > 0 ? ` (₦${clawbackOffsetApplied.toLocaleString()} applied to pending refund recovery)` : ''} and the remaining 50% (₦${heldRemainingAmount.toLocaleString()}) releases after the ${protectionHours}-hour Buyer Protection window.`
              : `Delivery of order ${orderRef} is verified. Under ${sellerRep?.tierDef.fullLabel || 'T1 – Developing Seller'} settlement, 100% of net proceeds remain in the ${protectionHours}-hour Buyer Protection Hold and release automatically once the window closes without a dispute.`,
          ctaPath: '/seller/payouts',
          ctaLabel: 'Track Payout Schedule',
          details: [
            {
              label: 'Seller Tier',
              value: sellerRep?.tierDef.fullLabel || 'T1 – Developing Seller',
            },
            {
              label: 'Released Now',
              value: `₦${immediateReleaseAmount.toLocaleString()} (${immediatePct}%)`,
            },
            {
              label: 'In 72h Hold',
              value: `₦${heldRemainingAmount.toLocaleString()} (${100 - immediatePct}%)`,
            },
          ],
        })
      : Promise.resolve(),
  ])

  return {
    alreadyVerified: false,
    sellerTier,
    immediatePercent: immediatePct,
    immediateReleaseAmount,
    clawbackOffsetApplied,
    heldRemainingAmount,
    protectionDays,
    protectionEnds,
  }
}
