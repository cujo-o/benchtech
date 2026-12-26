'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getAdminDb } from '@/lib/supabase/admin'
import { restoreOrderInventoryStock } from '@/lib/inventory/stockSafety'
import {
  getPlatformPolicyConfig,
  invalidatePlatformPolicyCache,
} from '@/lib/platformSettings'
import { invalidateAdminSidebarCountsCache } from '@/lib/admin/sidebarCounts'
import { invalidateSellerReputationCache } from '@/lib/reputation/engine'
import { invalidateSellerBillingCache } from '@/lib/seller/listingBilling'
import { sendOrderStatusNotificationEmail } from '@/lib/notifications/orderEmail'
import {
  applyTieredDeliverySettlement,
  offsetPendingSellerClawbacks,
} from '@/lib/payments/tieredDeliverySettlement'

async function requireAdmin() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) throw new Error('Unauthorized')

  const adminDb = getAdminDb()
  const { data: profile } = await adminDb
    .from('profiles')
    .select('full_name, business_name, role, roles, is_admin')
    .eq('id', user.id)
    .maybeSingle()

  const roles: string[] = Array.isArray(profile?.roles)
    ? profile.roles
    : profile?.role
    ? [profile.role]
    : []

  if (profile?.role !== 'admin' && profile?.is_admin !== true && !roles.includes('admin')) {
    throw new Error('Forbidden')
  }

  return { user, profile, adminDb }
}

/* =========================================================================
   1. ORDERS, COURIER ATTRIBUTION & ESCROW SETTLEMENT ACTIONS
   ========================================================================= */
export async function adminVerifyOrderDelivery(
  orderId: string,
  deliveredByName?: string
): Promise<void> {
  const { user, profile, adminDb } = await requireAdmin()

  const { data: existingOrder } = await adminDb
    .from('orders')
    .select('courier_id, courier_name, courier_phone')
    .eq('id', orderId)
    .maybeSingle()

  const finalCourierName =
    deliveredByName?.trim() ||
    existingOrder?.courier_name ||
    profile?.full_name ||
    profile?.business_name ||
    'Admin Verified'

  await applyTieredDeliverySettlement({
    orderId,
    actorId: user.id,
    verifiedBy: 'admin_override',
    courierId: existingOrder?.courier_id || user.id,
    courierName: finalCourierName,
    courierPhone: existingOrder?.courier_phone || null,
  })

  revalidatePath('/admin/orders')
  revalidatePath('/admin/deliveries')
  revalidatePath('/delivery')
  revalidatePath('/seller/wallet')
  revalidatePath('/seller/payouts')
  revalidatePath('/seller/orders')
  revalidatePath('/admin')
}

export async function adminUpdateOrderCourier(formData: FormData): Promise<void> {
  const { user, adminDb } = await requireAdmin()
  const orderId = ((formData.get('orderId') as string) || '').trim()
  const courierId = ((formData.get('courierId') as string) || '').trim()
  const customCourierName = ((formData.get('courierName') as string) || '').trim()

  if (!orderId) return

  let resolvedName = customCourierName
  let resolvedPhone: string | null = null

  if (courierId) {
    const { data: courierProfile } = await adminDb
      .from('profiles')
      .select('full_name, business_name, phone')
      .eq('id', courierId)
      .maybeSingle()

    if (courierProfile) {
      resolvedName =
        courierProfile.full_name || courierProfile.business_name || resolvedName
      resolvedPhone = courierProfile.phone || null
    }
  }

  await adminDb
    .from('orders')
    .update({
      courier_id: courierId || null,
      courier_name: resolvedName || null,
      ...(resolvedPhone ? { courier_phone: resolvedPhone } : {}),
      updated_at: new Date().toISOString(),
    })
    .eq('id', orderId)

  await adminDb.from('audit_events').insert({
    actor_id: user.id,
    action: 'admin_updated_order_deliverer',
    target_type: 'order',
    target_id: orderId,
    result: resolvedName || 'assigned',
    metadata: { courier_id: courierId, courier_name: resolvedName },
  })

  revalidatePath('/admin/orders')
  revalidatePath('/admin/deliveries')
  revalidatePath('/delivery')
}

export async function adminReleaseOrderPayout(orderId: string): Promise<void> {
  const { user, adminDb } = await requireAdmin()

  const { data: order } = await adminDb
    .from('orders')
    .select('*')
    .eq('id', orderId)
    .maybeSingle()

  if (!order || order.payout_status === 'paid') return

  const fullPayout = Math.max(0, Number(order.seller_payout || order.amount || 0))
  const alreadyReleasedPct = order.early_payout_claimed
    ? Math.min(100, Math.max(0, Number(order.early_payout_percentage || 0)))
    : 0
  const payoutAmount = Math.max(
    0,
    fullPayout - Math.round((fullPayout * alreadyReleasedPct) / 100)
  )

  const { netCreditAmount, totalOffsetApplied } =
    payoutAmount > 0 && order.seller_id
      ? await offsetPendingSellerClawbacks({
          sellerId: order.seller_id,
          grossCreditAmount: payoutAmount,
          sourceOrderId: orderId,
          sourceOrderNumber: order.order_number || orderId.slice(0, 8),
          actorId: user.id,
        })
      : { netCreditAmount: payoutAmount, totalOffsetApplied: 0 }

  if (netCreditAmount > 0 && order.seller_id) {
    const { data: sellerProfile } = await adminDb
      .from('profiles')
      .select('available_payout')
      .eq('id', order.seller_id)
      .maybeSingle()

    const updatedBalance = Number(sellerProfile?.available_payout || 0) + netCreditAmount

    await adminDb
      .from('profiles')
      .update({
        available_payout: updatedBalance,
        updated_at: new Date().toISOString(),
      })
      .eq('id', order.seller_id)
  }

  await adminDb
    .from('orders')
    .update({
      payout_status: 'paid',
      order_status: 'completed',
      status: 'completed',
      updated_at: new Date().toISOString(),
    })
    .eq('id', orderId)

  await adminDb.from('audit_events').insert({
    actor_id: user.id,
    action: 'admin_released_order_payout',
    target_type: 'order',
    target_id: orderId,
    result: 'paid',
    metadata: {
      amount: payoutAmount,
      clawback_offset_applied: totalOffsetApplied,
      net_credited_to_wallet: netCreditAmount,
      seller_id: order.seller_id,
    },
  })

  revalidatePath('/admin/orders')
  revalidatePath('/admin/payouts')
  revalidatePath('/seller/wallet')
  revalidatePath('/admin')
}

export async function adminRefundOrder(orderId: string): Promise<void> {
  const { user, adminDb } = await requireAdmin()
  const now = new Date().toISOString()

  const { data: order } = await adminDb
    .from('orders')
    .select(
      'id, order_number, buyer_id, seller_id, total_amount, amount, seller_payout, payout_status, early_payout_claimed, early_payout_percentage, payment_reference'
    )
    .eq('id', orderId)
    .maybeSingle()

  const refundAmount = Number(order?.total_amount || order?.amount || 0)
  const fullSellerPayout = Math.max(0, Number(order?.seller_payout || refundAmount))
  // Bug #2 fix: Recover BOTH full post-payout releases (T3 / completed) AND partial T2 (50%) early releases!
  const releasedPct =
    order?.payout_status === 'paid'
      ? 100
      : order?.early_payout_claimed
      ? Math.min(100, Math.max(0, Number(order?.early_payout_percentage || 0)))
      : 0
  const alreadyReleasedAmount = Math.round((fullSellerPayout * releasedPct) / 100)
  const wasPayoutAlreadySettled = alreadyReleasedAmount > 0

  await adminDb
    .from('orders')
    .update({
      order_status: 'refunded',
      status: 'refunded',
      payout_status: 'cancelled',
      updated_at: now,
    })
    .eq('id', orderId)

  let postPayoutRecovery:
    | {
        clawbackAmount: number
        releasedPercent: number
        offsetFromAvailable: number
        remainingRecoveryOwed: number
      }
    | null = null

  if (order) {
    // Scenario #15 & T2/T3 Early Release Clawback: Refund / chargeback after partial (50%) or full (100%) seller release
    if (alreadyReleasedAmount > 0 && order.seller_id) {
      const clawbackAmount = alreadyReleasedAmount
      const { data: sellerProf } = await adminDb
        .from('profiles')
        .select('available_payout')
        .eq('id', order.seller_id)
        .maybeSingle()

      const currentAvailable = Math.max(
        0,
        Number(sellerProf?.available_payout || 0)
      )
      const offsetFromAvailable = Math.min(currentAvailable, clawbackAmount)
      const remainingRecoveryOwed = Math.max(
        0,
        clawbackAmount - offsetFromAvailable
      )

      if (offsetFromAvailable > 0) {
        await adminDb
          .from('profiles')
          .update({
            available_payout: currentAvailable - offsetFromAvailable,
            updated_at: now,
          })
          .eq('id', order.seller_id)
      }

      postPayoutRecovery = {
        clawbackAmount,
        releasedPercent: releasedPct,
        offsetFromAvailable,
        remainingRecoveryOwed,
      }

      await adminDb.from('audit_events').insert({
        actor_id: user.id,
        action: 'post_payout_refund_clawback',
        target_type: 'order',
        target_id: orderId,
        result: remainingRecoveryOwed > 0 ? 'recovery_pending' : 'offset_recovered',
        metadata: {
          order_number: order.order_number || orderId,
          seller_id: order.seller_id,
          released_percent: releasedPct,
          clawback_amount: clawbackAmount,
          offset_from_available: offsetFromAvailable,
          remaining_recovery_owed: remainingRecoveryOwed,
          recorded_at: now,
        },
      })

      try {
        await adminDb.from('support_tickets').insert({
          ticket_number: `CB-${Date.now().toString(36).toUpperCase().slice(-6)}`,
          user_id: order.seller_id,
          order_id: orderId,
          category: 'orders_payments',
          queue: 'payments_disputes',
          priority: 'P1',
          status: 'open',
          subject: `Post-Payout Refund / Clawback Recovery (${releasedPct}%): ${order.order_number || orderId.slice(0, 8)}`,
          summary: `Order was refunded after ${releasedPct}% seller payout release. Clawback target: ₦${clawbackAmount.toLocaleString()} (₦${offsetFromAvailable.toLocaleString()} offset from available balance; ₦${remainingRecoveryOwed.toLocaleString()} remaining recovery owed—will auto-offset from next settlement).`,
          next_action:
            remainingRecoveryOwed > 0
              ? 'Remaining recovery will auto-offset from next seller settlement; review before approving withdrawals.'
              : 'Full clawback recovered from available seller wallet balance.',
          escalated_to_human: true,
          created_at: now,
          updated_at: now,
        })
      } catch {}
    }

    try {
      await adminDb.from('refunds').insert({
        refund_number: `RF-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`,
        order_id: orderId,
        buyer_id: order.buyer_id,
        seller_id: order.seller_id,
        amount: refundAmount,
        status: 'approved',
        reason: wasPayoutAlreadySettled
          ? 'Admin post-payout refund / chargeback recovery'
          : 'Admin full refund arbitration',
        created_at: now,
        updated_at: now,
      })
    } catch {}

    try {
      await restoreOrderInventoryStock({
        orderId,
        actorId: user.id,
        reason: 'admin_full_refund',
      })
    } catch {}

    // Reverse any settled ad attribution on refunded orders so ROAS & ad billing stay accurate
    try {
      await adminDb
        .from('ad_attributions')
        .update({ settled: false })
        .eq('order_id', orderId)
    } catch {}
  }

  await adminDb.from('audit_events').insert({
    actor_id: user.id,
    action: 'admin_refunded_order',
    target_type: 'order',
    target_id: orderId,
    result: 'refunded',
    metadata: {
      amount: refundAmount,
      was_payout_already_settled: wasPayoutAlreadySettled,
      post_payout_recovery: postPayoutRecovery,
    },
  })

  revalidatePath('/admin/orders')
  revalidatePath(`/admin/orders/${orderId}`)
  if (order?.seller_id) {
    invalidateSellerReputationCache(order.seller_id)
  }
  invalidateAdminSidebarCountsCache()

  revalidatePath('/admin/disputes')
  revalidatePath(`/orders/${orderId}`)
  revalidatePath('/admin')
}

export async function adminPartialRefundOrder(formData: FormData): Promise<void> {
  const { user, adminDb } = await requireAdmin()
  const orderId = String(formData.get('orderId') || '').trim()
  const refundAmount = Math.round(Number(formData.get('refundAmount') || 0))
  const reason = String(formData.get('reason') || 'Admin partial refund settlement').trim()

  if (!orderId || refundAmount <= 0) return

  const { data: order } = await adminDb
    .from('orders')
    .select('*')
    .eq('id', orderId)
    .maybeSingle()

  if (!order || order.payout_status === 'paid' || order.order_status === 'refunded') return

  const gross = Number(order.total_amount || order.amount || 0)
  const boundedRefund = Math.min(refundAmount, gross)
  const remainingSellerNet = Math.max(0, Number(order.seller_payout || 0) - boundedRefund)
  const now = new Date().toISOString()

  try {
    await adminDb.from('refunds').insert({
      refund_number: `RF-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`,
      order_id: orderId,
      buyer_id: order.buyer_id,
      seller_id: order.seller_id,
      amount: boundedRefund,
      status: 'approved',
      reason: `Partial refund: ${reason}`,
      created_at: now,
      updated_at: now,
    })
  } catch {}

  if (remainingSellerNet > 0 && order.seller_id) {
    const { data: sellerProf } = await adminDb
      .from('profiles')
      .select('available_payout')
      .eq('id', order.seller_id)
      .maybeSingle()

    await adminDb
      .from('profiles')
      .update({
        available_payout: Number(sellerProf?.available_payout || 0) + remainingSellerNet,
        updated_at: now,
      })
      .eq('id', order.seller_id)
  }

  await adminDb
    .from('orders')
    .update({
      order_status: 'completed',
      status: 'completed',
      payout_status: 'paid',
      dispute_status: 'resolved',
      updated_at: now,
    })
    .eq('id', orderId)

  await adminDb
    .from('disputes')
    .update({
      status: 'resolved',
      resolution: 'partial_refund',
      resolved_at: now,
    })
    .eq('order_id', orderId)
    .neq('status', 'resolved')

  await adminDb.from('audit_events').insert({
    actor_id: user.id,
    action: 'admin_issued_partial_refund',
    target_type: 'order',
    target_id: orderId,
    result: 'partial_refund',
    metadata: {
      refund_amount: boundedRefund,
      seller_net_released: remainingSellerNet,
      reason,
    },
  })

  revalidatePath('/admin/orders')
  revalidatePath(`/admin/orders/${orderId}`)
  if (order?.seller_id) {
    invalidateSellerReputationCache(order.seller_id)
  }
  invalidateAdminSidebarCountsCache()

  revalidatePath('/admin/disputes')
  revalidatePath(`/orders/${orderId}`)
  revalidatePath('/seller/wallet')
}

/* =========================================================================
   2. SELLER BANK PAYOUTS & WITHDRAWAL REQUEST APPROVAL ACTIONS
   ========================================================================= */
export async function adminApproveWithdrawalRequest(
  withdrawalEventId: string
): Promise<void> {
  const { user, adminDb } = await requireAdmin()

  const { data: ev } = await adminDb
    .from('audit_events')
    .select('*')
    .eq('id', withdrawalEventId)
    .maybeSingle()

  if (!ev) return

  const updatedMetadata = {
    ...(ev.metadata || {}),
    settled_by: user.id,
    settled_at: new Date().toISOString(),
  }

  await adminDb
    .from('audit_events')
    .update({
      result: 'paid',
      metadata: updatedMetadata,
    })
    .eq('id', withdrawalEventId)

  await adminDb.from('audit_events').insert({
    actor_id: user.id,
    action: 'admin_approved_bank_withdrawal',
    target_type: 'payout',
    target_id: ev.target_id || ev.actor_id,
    result: 'paid',
    metadata: updatedMetadata,
  })

  revalidatePath('/admin/payouts')
  revalidatePath('/admin/finance')
  revalidatePath('/seller/wallet')
  revalidatePath('/seller/payouts')
  revalidatePath('/admin')
}

export async function adminSyncSellerWalletBalance(sellerId: string): Promise<void> {
  const { user, adminDb } = await requireAdmin()

  const [{ data: orders }, { data: withdrawals }, { data: ledgerEarly }] =
    await Promise.all([
      adminDb
        .from('orders')
        .select('id, seller_payout, status, order_status, payout_status')
        .eq('seller_id', sellerId),
      adminDb
        .from('audit_events')
        .select('metadata')
        .eq('actor_id', sellerId)
        .eq('action', 'seller_requested_bank_withdrawal'),
      adminDb
        .from('financial_ledger')
        .select('amount, reference')
        .eq('seller_id', sellerId)
        .eq('transaction_type', 'payout_disbursed'),
    ])

  const earlyCredited = (ledgerEarly || []).reduce(
    (sum, e) => sum + Number(e.amount || 0),
    0
  )

  const settledOrdersSum = (orders || [])
    .filter((o) => o.payout_status === 'paid' || o.order_status === 'completed')
    .reduce((sum, o) => sum + Number(o.seller_payout || 0), 0)

  const baseCredited = Math.max(earlyCredited, settledOrdersSum)

  const totalWithdrawn = (withdrawals || []).reduce(
    (sum, w: any) => sum + Number(w.metadata?.amount || 0),
    0
  )

  const accurateAvailable = Math.max(0, baseCredited - totalWithdrawn)

  await adminDb
    .from('profiles')
    .update({
      available_payout: accurateAvailable,
      updated_at: new Date().toISOString(),
    })
    .eq('id', sellerId)

  await adminDb.from('audit_events').insert({
    actor_id: user.id,
    action: 'admin_synced_seller_wallet',
    target_type: 'profile',
    target_id: sellerId,
    result: 'synced',
    metadata: {
      baseCredited,
      totalWithdrawn,
      accurateAvailable,
    },
  })

  revalidatePath('/admin/payouts')
  revalidatePath('/seller/wallet')
  revalidatePath('/seller/payouts')
}

export async function adminSettleSellerBalance(sellerId: string): Promise<void> {
  const { user, adminDb } = await requireAdmin()

  const { data: seller } = await adminDb
    .from('profiles')
    .select('available_payout, business_name, full_name, bank_name, account_number, account_name')
    .eq('id', sellerId)
    .maybeSingle()

  const amountSettled = Number(seller?.available_payout || 0)
  if (amountSettled <= 0) return

  const settlementRef = `WD-ADM-${Date.now().toString().slice(-6)}`

  await adminDb
    .from('profiles')
    .update({
      available_payout: 0,
      updated_at: new Date().toISOString(),
    })
    .eq('id', sellerId)

  await adminDb
    .from('audit_events')
    .update({ result: 'paid' })
    .eq('actor_id', sellerId)
    .eq('action', 'seller_requested_bank_withdrawal')
    .eq('result', 'processing')

  await adminDb.from('audit_events').insert({
    actor_id: sellerId,
    action: 'seller_requested_bank_withdrawal',
    target_type: 'payout',
    target_id: sellerId,
    result: 'paid',
    metadata: {
      reference: settlementRef,
      amount: amountSettled,
      bank_name: seller?.bank_name || 'Bank Transfer',
      account_number: seller?.account_number || '',
      account_name: seller?.account_name || seller?.business_name || seller?.full_name,
      settled_by_admin: user.id,
    },
  })

  revalidatePath('/admin/payouts')
  revalidatePath('/seller/wallet')
  revalidatePath('/admin')
}

/* =========================================================================
   3. USERS, MERCHANTS & DELIVERERS MANAGEMENT ACTIONS
   ========================================================================= */
export type UserCapabilityFlag =
  | 'admin'
  | 'seller'
  | 'delivery'
  | 'buyer_only'
  | 'verified'
  | 'pro'
  | 'pro_max'
  | 'suspended'

export async function adminToggleUserCapability(
  targetUserId: string,
  capability: UserCapabilityFlag,
  enabled: boolean
): Promise<{ ok: boolean; error?: string }> {
  try {
    const { user, adminDb } = await requireAdmin()

    if (
      targetUserId === user.id &&
      ((capability === 'admin' && !enabled) ||
        capability === 'buyer_only' ||
        (capability === 'suspended' && enabled))
    ) {
      return {
        ok: false,
        error: 'You cannot revoke your own admin access or suspend your own account.',
      }
    }

    const { data: existing, error: fetchErr } = await adminDb
      .from('profiles')
      .select(
        'role, roles, is_admin, is_seller, is_delivery, tech_trust_status, verification_state, seller_plan, subscription_tier'
      )
      .eq('id', targetUserId)
      .maybeSingle()

    if (fetchErr || !existing) {
      return { ok: false, error: 'User profile not found.' }
    }

    const now = new Date().toISOString()

    const currentRoles: string[] = Array.isArray(existing.roles)
      ? existing.roles
      : existing.role
      ? [existing.role]
      : ['buyer']

    let isAdmin =
      existing.role === 'admin' ||
      existing.is_admin === true ||
      currentRoles.includes('admin')
    let isSeller =
      existing.role === 'seller' ||
      existing.is_seller === true ||
      currentRoles.includes('seller')
    let isDelivery =
      existing.role === 'delivery' ||
      existing.is_delivery === true ||
      currentRoles.includes('delivery')

    const updates: Record<string, any> = { updated_at: now }
    let auditAction = `admin_toggled_${capability}`
    let auditResult = enabled ? 'enabled' : 'disabled'

    const resolvePrimaryRole = (
      adm: boolean,
      sel: boolean,
      del: boolean
    ): 'admin' | 'seller' | 'delivery' | 'buyer' => {
      if (adm) return 'admin'
      if (sel) return 'seller'
      if (del) return 'delivery'
      return 'buyer'
    }

    const buildRolesArray = (adm: boolean, sel: boolean, del: boolean) => {
      const next = new Set<string>(['buyer'])
      if (adm) next.add('admin')
      if (sel) next.add('seller')
      if (del) next.add('delivery')
      return Array.from(next)
    }

    if (capability === 'admin') {
      isAdmin = enabled
      updates.is_admin = isAdmin
      updates.roles = buildRolesArray(isAdmin, isSeller, isDelivery)
      updates.role = resolvePrimaryRole(isAdmin, isSeller, isDelivery)
      auditAction = enabled ? 'admin_granted_admin_role' : 'admin_revoked_admin_role'
      auditResult = updates.role
    } else if (capability === 'seller') {
      isSeller = enabled
      updates.is_seller = isSeller
      updates.roles = buildRolesArray(isAdmin, isSeller, isDelivery)
      updates.role = resolvePrimaryRole(isAdmin, isSeller, isDelivery)
      auditAction = enabled ? 'admin_granted_seller_role' : 'admin_revoked_seller_role'
      auditResult = updates.role
    } else if (capability === 'delivery') {
      isDelivery = enabled
      updates.is_delivery = isDelivery
      updates.roles = buildRolesArray(isAdmin, isSeller, isDelivery)
      updates.role = resolvePrimaryRole(isAdmin, isSeller, isDelivery)
      auditAction = enabled
        ? 'admin_granted_deliverer_role'
        : 'admin_revoked_deliverer_role'
      auditResult = updates.role
    } else if (capability === 'buyer_only') {
      isAdmin = false
      isSeller = false
      isDelivery = false
      updates.role = 'buyer'
      updates.roles = ['buyer']
      updates.is_admin = false
      updates.is_seller = false
      updates.is_delivery = false
      auditAction = 'admin_reset_user_to_buyer'
      auditResult = 'buyer'
    } else if (capability === 'verified') {
      updates.tech_trust_status = enabled ? 'verified' : 'unverified'
      updates.verification_state = enabled ? 'verified' : 'action_required'
      if (enabled) {
        isSeller = true
        updates.is_seller = true
        updates.roles = buildRolesArray(isAdmin, isSeller, isDelivery)
        updates.role = resolvePrimaryRole(isAdmin, isSeller, isDelivery)
      }
      await adminDb
        .from('seller_verifications')
        .update({
          status: enabled ? 'verified' : 'action_required',
          reviewed_by: user.id,
          reviewed_at: now,
        })
        .eq('seller_id', targetUserId)
      auditAction = enabled ? 'admin_verified_store' : 'admin_unverified_store'
      auditResult = updates.tech_trust_status
    } else if (capability === 'pro') {
      updates.seller_plan = enabled ? 'pro' : 'free'
      updates.subscription_tier = enabled ? 'pro' : 'free'
      updates.subscription_plan = enabled ? 'professional' : 'free'
      updates.max_listings = 9999
      updates.listing_credits = enabled ? 25 : 5
      updates.max_images_per_listing = enabled ? 20 : 10
      auditAction = enabled ? 'admin_granted_pro_plan' : 'admin_revoked_pro_plan'
      auditResult = updates.seller_plan
    } else if (capability === 'pro_max') {
      updates.seller_plan = enabled ? 'pro_max' : 'free'
      updates.subscription_tier = enabled ? 'pro' : 'free'
      updates.subscription_plan = enabled ? 'pro_max' : 'free'
      updates.max_listings = 9999
      updates.listing_credits = enabled ? 75 : 5
      updates.max_images_per_listing = enabled ? 25 : 10
      auditAction = enabled
        ? 'admin_granted_pro_max_plan'
        : 'admin_revoked_pro_max_plan'
      auditResult = updates.seller_plan
    } else if (capability === 'suspended') {
      updates.verification_state = enabled ? 'suspended' : 'verified'
      if (enabled) {
        updates.tech_trust_status = 'unverified'
        await adminDb
          .from('products')
          .update({ status: 'hidden', updated_at: now })
          .eq('seller_id', targetUserId)
      }
      auditAction = enabled ? 'admin_suspended_account' : 'admin_restored_account'
      auditResult = updates.verification_state
    }

    const { error: updateErr } = await adminDb
      .from('profiles')
      .update(updates)
      .eq('id', targetUserId)

    if (updateErr) {
      return { ok: false, error: updateErr.message }
    }

    await adminDb.from('audit_events').insert({
      actor_id: user.id,
      action: auditAction,
      target_type: 'profile',
      target_id: targetUserId,
      result: auditResult,
    })

    if (capability === 'verified' || capability === 'suspended') {
      invalidateSellerReputationCache(targetUserId)
    }

    revalidatePath('/admin/users')
    revalidatePath('/admin/deliveries')
    revalidatePath('/admin/verifications')
    revalidatePath('/admin/techpass')
    revalidatePath('/delivery')
    revalidatePath('/sellers')
    revalidatePath(`/sellers/${targetUserId}`)
    revalidatePath('/seller/subscription')
    revalidatePath('/seller/branches')
    revalidatePath('/seller/team')
    revalidatePath('/seller/intelligence')
    revalidatePath('/seller/listings')
    revalidatePath('/admin')

    return { ok: true }
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Failed to update user.' }
  }
}

export async function adminUpdateUserRole(
  targetUserId: string,
  role: 'buyer' | 'seller' | 'delivery' | 'admin'
): Promise<void> {
  const { user, adminDb } = await requireAdmin()

  const { data: existing } = await adminDb
    .from('profiles')
    .select('roles, is_seller, is_delivery')
    .eq('id', targetUserId)
    .maybeSingle()

  const currentRoles: string[] = Array.isArray(existing?.roles)
    ? existing.roles
    : ['buyer']

  const updatedRoles = Array.from(new Set([...currentRoles, 'buyer', role]))

  const updates: Record<string, any> = {
    role,
    roles: updatedRoles,
    is_admin: role === 'admin',
    is_seller: role === 'seller' || role === 'admin' || Boolean(existing?.is_seller),
    is_delivery: role === 'delivery' || Boolean(existing?.is_delivery),
    updated_at: new Date().toISOString(),
  }

  await adminDb.from('profiles').update(updates).eq('id', targetUserId)

  await adminDb.from('audit_events').insert({
    actor_id: user.id,
    action: 'admin_changed_user_role',
    target_type: 'profile',
    target_id: targetUserId,
    result: role,
  })

  revalidatePath('/admin/users')
  revalidatePath('/admin/deliveries')
  revalidatePath('/delivery')
  revalidatePath('/admin')
}

export async function adminToggleDeliverer(
  targetUserId: string,
  makeDeliverer: boolean
): Promise<void> {
  const { user, adminDb } = await requireAdmin()

  const { data: existing } = await adminDb
    .from('profiles')
    .select('role, roles')
    .eq('id', targetUserId)
    .maybeSingle()

  const currentRoles: string[] = Array.isArray(existing?.roles)
    ? existing.roles
    : existing?.role
    ? [existing.role]
    : ['buyer']

  const nextRoles = makeDeliverer
    ? Array.from(new Set([...currentRoles, 'buyer', 'delivery']))
    : currentRoles.filter((r) => r !== 'delivery')

  const nextPrimaryRole = makeDeliverer
    ? existing?.role === 'admin'
      ? 'admin'
      : 'delivery'
    : existing?.role === 'delivery'
    ? nextRoles.includes('seller')
      ? 'seller'
      : 'buyer'
    : existing?.role || 'buyer'

  await adminDb
    .from('profiles')
    .update({
      role: nextPrimaryRole,
      roles: nextRoles,
      is_delivery: makeDeliverer,
      updated_at: new Date().toISOString(),
    })
    .eq('id', targetUserId)

  await adminDb.from('audit_events').insert({
    actor_id: user.id,
    action: makeDeliverer ? 'admin_granted_deliverer_role' : 'admin_revoked_deliverer_role',
    target_type: 'profile',
    target_id: targetUserId,
    result: makeDeliverer ? 'delivery' : nextPrimaryRole,
  })

  revalidatePath('/admin/users')
  revalidatePath('/admin/deliveries')
  revalidatePath('/delivery')
  revalidatePath('/admin')
}

export async function adminToggleSellerVerify(
  targetUserId: string,
  verify: boolean
): Promise<void> {
  const { user, adminDb } = await requireAdmin()

  await adminDb
    .from('profiles')
    .update({
      tech_trust_status: verify ? 'verified' : 'unverified',
      verification_state: verify ? 'verified' : 'action_required',
      is_seller: true,
      role: 'seller',
      updated_at: new Date().toISOString(),
    })
    .eq('id', targetUserId)

  await adminDb
    .from('seller_verifications')
    .update({
      status: verify ? 'verified' : 'action_required',
      reviewed_by: user.id,
      reviewed_at: new Date().toISOString(),
    })
    .eq('seller_id', targetUserId)

  invalidateSellerReputationCache(targetUserId)

  revalidatePath('/admin/users')
  revalidatePath('/admin/verifications')
  revalidatePath('/sellers')
  revalidatePath(`/sellers/${targetUserId}`)
}

export async function adminToggleProPlan(
  targetUserId: string,
  makePro: boolean
): Promise<void> {
  const { adminDb } = await requireAdmin()

  await adminDb
    .from('profiles')
    .update({
      seller_plan: makePro ? 'pro' : 'free',
      subscription_tier: makePro ? 'pro' : 'free',
      updated_at: new Date().toISOString(),
    })
    .eq('id', targetUserId)

  revalidatePath('/admin/users')
  revalidatePath('/admin/techpass')
}

/* =========================================================================
   4. PRODUCT CATALOG MODERATION ACTIONS
   ========================================================================= */
export async function adminUpdateProductStatus(
  productId: string,
  status: 'published' | 'hidden'
): Promise<void> {
  const { adminDb } = await requireAdmin()

  await adminDb
    .from('products')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', productId)

  revalidatePath('/admin/listings')
  revalidatePath('/admin/products')
  revalidatePath('/admin/reports')
  revalidatePath('/products')
  revalidatePath('/feed')
}

export async function adminToggleProductFeatured(
  productId: string,
  featured: boolean
): Promise<void> {
  const { adminDb } = await requireAdmin()
  const featuredUntil = featured
    ? new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString()
    : null

  await adminDb
    .from('products')
    .update({
      is_featured: featured,
      featured_until: featuredUntil,
      updated_at: new Date().toISOString(),
    })
    .eq('id', productId)

  revalidatePath('/admin/listings')
  revalidatePath('/admin/products')
  revalidatePath('/feed')
}

export async function adminDeleteProduct(productId: string): Promise<void> {
  const { adminDb } = await requireAdmin()
  await adminDb.from('products').delete().eq('id', productId)

  revalidatePath('/admin/listings')
  revalidatePath('/admin/products')
  revalidatePath('/products')
  revalidatePath('/feed')
}

/* =========================================================================
   5. DISPUTE ARBITRATION ACTIONS
   ========================================================================= */
export async function adminResolveDispute(
  disputeId: string,
  orderId: string,
  resolution: 'release_to_seller' | 'refund_buyer',
  options?: {
    faultAttribution?: 'seller' | 'delivery_provider' | 'buyer' | 'shared_or_undetermined'
    resolutionNotes?: string
  }
): Promise<void> {
  const { user, adminDb } = await requireAdmin()
  const now = new Date().toISOString()
  const faultTag = options?.faultAttribution || (resolution === 'refund_buyer' ? 'seller' : 'buyer')
  const reasonText = (options?.resolutionNotes || '').trim()

  await adminDb
    .from('disputes')
    .update({
      status: 'resolved',
      resolution,
      resolution_notes:
        reasonText ||
        `Arbitration decision (${resolution.replace(/_/g, ' ')}) — attributed to: ${faultTag.replace(/_/g, ' ')}.`,
      resolved_by: user.id,
      resolved_at: now,
      updated_at: now,
    })
    .eq('id', disputeId)

  if (resolution === 'release_to_seller') {
    await adminReleaseOrderPayout(orderId)
  } else {
    await adminRefundOrder(orderId)
  }

  await adminDb
    .from('orders')
    .update({ dispute_status: 'resolved', updated_at: now })
    .eq('id', orderId)

  const { data: disputeRow } = await adminDb
    .from('disputes')
    .select('id, case_number, buyer_id, seller_id')
    .eq('id', disputeId)
    .maybeSingle()

  await adminDb.from('audit_events').insert({
    actor_id: user.id,
    action: 'admin_resolved_dispute',
    target_type: 'dispute',
    target_id: disputeId,
    result: resolution,
    metadata: {
      order_id: orderId,
      fault_attribution: faultTag,
      resolution_notes: reasonText || null,
      resolved_at: now,
    },
  })

  if (disputeRow) {
    const caseRef = disputeRow.case_number || disputeId.slice(0, 8)
    const outcomeLabel =
      resolution === 'release_to_seller'
        ? 'Resolved in Seller’s Favor (Payout Released)'
        : 'Resolved in Buyer’s Favor (Refund Approved)'
    const decisionSummary = `${outcomeLabel}. Attributed responsibility: ${faultTag.replace(/_/g, ' ')}.${
      reasonText ? ` Notes: ${reasonText}` : ''
    } Either party may submit a formal appeal within 7 days of this decision.`

    await Promise.all([
      disputeRow.buyer_id
        ? sendOrderStatusNotificationEmail({
            recipientUserId: disputeRow.buyer_id,
            orderId,
            orderNumber: caseRef,
            event: 'dispute_resolved',
            subject: `Dispute Decision Recorded — Case ${caseRef}`,
            headline: `Decision Issued for Case ${caseRef}`,
            summary: decisionSummary,
            ctaPath: `/disputes/${disputeId}`,
            ctaLabel: 'View Decision & Appeal Options',
            details: [
              { label: 'Case Number', value: caseRef },
              { label: 'Decision', value: outcomeLabel },
              { label: 'Responsibility', value: faultTag.replace(/_/g, ' ') },
            ],
          })
        : Promise.resolve(),
      disputeRow.seller_id
        ? sendOrderStatusNotificationEmail({
            recipientUserId: disputeRow.seller_id,
            orderId,
            orderNumber: caseRef,
            event: 'dispute_resolved',
            subject: `Dispute Decision Recorded — Case ${caseRef}`,
            headline: `Decision Issued for Case ${caseRef}`,
            summary: decisionSummary,
            ctaPath: `/disputes/${disputeId}`,
            ctaLabel: 'View Decision & Appeal Options',
            details: [
              { label: 'Case Number', value: caseRef },
              { label: 'Decision', value: outcomeLabel },
              { label: 'Responsibility', value: faultTag.replace(/_/g, ' ') },
            ],
          })
        : Promise.resolve(),
    ])
  }

  if (disputeRow?.seller_id) {
    invalidateSellerReputationCache(disputeRow.seller_id)
  }
  invalidateAdminSidebarCountsCache()

  revalidatePath('/admin/disputes')
  revalidatePath(`/disputes/${disputeId}`)
  revalidatePath('/admin/orders')
  revalidatePath('/seller/reputation')
}

/* =========================================================================
   6. ADVERTISING & PROMOTIONS ACTIONS
   ========================================================================= */
export async function adminToggleAdCampaign(
  campaignId: string,
  nextStatus: 'active' | 'paused'
): Promise<void> {
  const { adminDb } = await requireAdmin()

  await adminDb
    .from('ad_campaigns')
    .update({ status: nextStatus, updated_at: new Date().toISOString() })
    .eq('id', campaignId)

  revalidatePath('/admin/advertising')
  revalidatePath('/seller/promotions')
  revalidatePath('/feed')
  revalidatePath('/')
}

export async function adminCreditSellerAdWallet(formData: FormData): Promise<void> {
  const { user, adminDb } = await requireAdmin()

  const sellerId = (formData.get('sellerId') as string) || ''
  const amount = Number(formData.get('amount') || 0)

  if (!sellerId || amount <= 0) return

  const { data: current } = await adminDb
    .from('ad_wallets')
    .select('balance')
    .eq('seller_id', sellerId)
    .maybeSingle()

  const newBalance = Number(current?.balance || 0) + amount

  await adminDb.from('ad_wallets').upsert(
    {
      seller_id: sellerId,
      balance: newBalance,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'seller_id' }
  )

  await adminDb.from('audit_events').insert({
    actor_id: user.id,
    action: 'admin_credited_ad_wallet',
    target_type: 'ad_wallet',
    target_id: sellerId,
    result: 'credited',
    metadata: { amount, new_balance: newBalance },
  })

  revalidatePath('/admin/advertising')
  revalidatePath('/seller/wallet')
  revalidatePath('/seller/promotions')
}

/* =========================================================================
   7. RISK, ANTI-FRAUD & RE-VERIFICATION ACTIONS
   ========================================================================= */
export async function adminTriggerSellerReverify(
  sellerId: string,
  reason: string
): Promise<void> {
  const { user, adminDb } = await requireAdmin()
  const now = new Date().toISOString()

  await adminDb
    .from('profiles')
    .update({
      verification_state: 'reverify',
      tech_trust_status: 'pending',
      verification_feedback: reason,
      updated_at: now,
    })
    .eq('id', sellerId)

  await adminDb
    .from('seller_verifications')
    .update({
      status: 'reverify',
      action_required_note: reason,
      updated_at: now,
    })
    .eq('seller_id', sellerId)

  await adminDb.from('audit_events').insert({
    actor_id: user.id,
    action: 'admin_triggered_seller_reverify',
    target_type: 'seller_verification',
    target_id: sellerId,
    result: 'reverify',
    metadata: { reason },
  })

  invalidateSellerReputationCache(sellerId)

  revalidatePath('/admin/risk')
  revalidatePath('/admin/verifications')
  revalidatePath('/admin/users')
  revalidatePath('/sellers')
  revalidatePath(`/sellers/${sellerId}`)
}

export async function adminSetSellerRestriction(
  sellerId: string,
  state: 'restricted' | 'suspended' | 'verified'
): Promise<void> {
  const { user, adminDb } = await requireAdmin()
  const now = new Date().toISOString()

  await adminDb
    .from('profiles')
    .update({
      verification_state: state,
      tech_trust_status: state === 'verified' ? 'verified' : 'unverified',
      updated_at: now,
    })
    .eq('id', sellerId)

  if (state === 'suspended') {
    await adminDb
      .from('products')
      .update({ status: 'hidden', updated_at: now })
      .eq('seller_id', sellerId)
  }

  await adminDb.from('audit_events').insert({
    actor_id: user.id,
    action: `admin_set_seller_${state}`,
    target_type: 'profile',
    target_id: sellerId,
    result: state,
  })

  invalidateSellerReputationCache(sellerId)

  revalidatePath('/admin/risk')
  revalidatePath('/admin/users')
  revalidatePath('/admin/listings')
  revalidatePath('/sellers')
  revalidatePath(`/sellers/${sellerId}`)
}

/* =========================================================================
   8. BUYER SOURCING & REQUESTS ACTIONS
   ========================================================================= */
export async function adminUpdateBuyingRequestStatus(
  requestId: string,
  status: 'confirmed' | 'completed' | 'cancelled'
): Promise<void> {
  const { adminDb } = await requireAdmin()

  await adminDb
    .from('buying_requests')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', requestId)

  revalidatePath('/admin/requests')
}

/* =========================================================================
   9. TECHSPIN REWARDS CONFIGURATION ACTIONS
   ========================================================================= */
export async function adminCreateTechSpinPrize(formData: FormData): Promise<void> {
  const { user, adminDb } = await requireAdmin()

  const label = ((formData.get('label') as string) || '').trim()
  const code = ((formData.get('code') as string) || '').trim().toUpperCase() || null
  const color = ((formData.get('color') as string) || '#2563EB').trim()
  const discountAmount = Number(formData.get('discountAmount') || 0)

  if (!label) return

  try {
    await adminDb.from('techspin_prizes').insert({
      label,
      code,
      color,
      is_active: true,
    })
  } catch {}

  await adminDb.from('audit_events').insert({
    actor_id: user.id,
    action: 'admin_created_techspin_prize',
    target_type: 'techspin',
    target_id: code || label,
    result: 'created',
    metadata: { label, code, color, discountAmount },
  })

  revalidatePath('/admin/techspin')
}

export async function adminDeleteTechSpinPrize(prizeId: string): Promise<void> {
  const { adminDb } = await requireAdmin()
  try {
    await adminDb.from('techspin_prizes').delete().eq('id', prizeId)
  } catch {}
  revalidatePath('/admin/techspin')
}

/* =========================================================================
   10. PLATFORM ECONOMICS & TRUST SETTINGS ACTIONS
   ========================================================================= */
export async function adminSavePlatformSettings(formData: FormData) {
  const { user, adminDb } = await requireAdmin()

  const standardCommission = Number(formData.get('standardCommission') || 7.0)
  const proCommission = Number(formData.get('proCommission') || 5.0)
  const adSaleFee = Number(formData.get('adSaleFee') || 2.5)
  const extraListingFeeNaira = Math.max(
    0,
    Math.min(5000, Math.round(Number(formData.get('extraListingFeeNaira') ?? 250)))
  )
  const inspectionDays = Math.max(
    1,
    Math.min(30, Number(formData.get('inspectionDays') || 7))
  )
  const highValueThreshold = Number(formData.get('highValueThreshold') || 800000)
  const minWithdrawalAmount = Number(
    formData.get('minWithdrawalAmount') || 2000
  )
  const abujaDispatchFee = Number(formData.get('abujaDispatchFee') || 2500)
  const deliveryPartnerSplitPercent = Math.max(
    10,
    Math.min(100, Number(formData.get('deliveryPartnerSplitPercent') || 80))
  )
  const approvedProofMethod = String(
    formData.get('approvedProofMethod') || 'otp'
  )

  try {
    await adminDb.from('platform_settings').upsert(
      {
        id: 'global_config',
        marketplace_commission_rate: standardCommission,
        promote_product_rate: adSaleFee,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    )
  } catch {}

  await adminDb.from('audit_events').insert({
    actor_id: user.id,
    action: 'admin_updated_platform_settings',
    target_type: 'platform_settings',
    target_id: 'global',
    result: 'updated',
    metadata: {
      standardCommission,
      proCommission,
      adSaleFee,
      extraListingFeeNaira,
      inspectionDays,
      highValueThreshold,
      minWithdrawalAmount,
      abujaDispatchFee,
      deliveryPartnerSplitPercent,
      approvedProofMethod,
    },
  })

  invalidatePlatformPolicyCache()
  invalidateAdminSidebarCountsCache()
  invalidateSellerBillingCache()

  revalidatePath('/admin/settings')
  revalidatePath('/admin/techpass')
  revalidatePath('/admin')
  revalidatePath('/checkout')
  revalidatePath('/delivery')
  revalidatePath('/seller/subscription')
  revalidatePath('/seller/listings')
  revalidatePath('/seller/listings/new')
  revalidatePath('/seller/wallet')
  return { success: true }
}

/* =========================================================================
   11. COMPATIBILITY EXPORTS FOR EXISTING ADMIN PAGES
   ========================================================================= */
export async function toggleProductStatus(
  productIdOrFormData: string | FormData,
  nextStatus?: string
): Promise<void> {
  const { adminDb } = await requireAdmin()

  let productId = ''
  let targetStatus = nextStatus

  if (typeof productIdOrFormData === 'string') {
    productId = productIdOrFormData
  } else if (productIdOrFormData instanceof FormData) {
    productId =
      (productIdOrFormData.get('productId') as string) ||
      (productIdOrFormData.get('id') as string) ||
      ''
    targetStatus =
      (productIdOrFormData.get('status') as string) ||
      (productIdOrFormData.get('nextStatus') as string) ||
      undefined
  }

  if (!productId) return

  if (!targetStatus) {
    const { data: current } = await adminDb
      .from('products')
      .select('status')
      .eq('id', productId)
      .maybeSingle()

    targetStatus = current?.status === 'published' ? 'hidden' : 'published'
  }

  await adminDb
    .from('products')
    .update({
      status: targetStatus,
      updated_at: new Date().toISOString(),
    })
    .eq('id', productId)

  revalidatePath('/admin/products')
  revalidatePath('/admin/listings')
  revalidatePath('/admin/reports')
  revalidatePath('/products')
  revalidatePath('/feed')
}

export async function updateSellerSubscription(
  sellerIdOrData:
    | string
    | FormData
    | {
        sellerId?: string
        userId?: string
        plan?: string
        tier?: string
        promoCredits?: number
      },
  planArg?: string,
  creditsArg?: number
) {
  const { user, adminDb } = await requireAdmin()

  let sellerId = ''
  let plan = planArg || 'pro'
  let promoCredits = creditsArg

  if (typeof sellerIdOrData === 'string') {
    sellerId = sellerIdOrData
  } else if (sellerIdOrData instanceof FormData) {
    sellerId =
      (sellerIdOrData.get('sellerId') as string) ||
      (sellerIdOrData.get('userId') as string) ||
      ''
    plan =
      (sellerIdOrData.get('plan') as string) ||
      (sellerIdOrData.get('tier') as string) ||
      'pro'
    if (sellerIdOrData.get('promoCredits')) {
      promoCredits = Number(sellerIdOrData.get('promoCredits'))
    }
  } else if (sellerIdOrData && typeof sellerIdOrData === 'object') {
    sellerId = sellerIdOrData.sellerId || sellerIdOrData.userId || ''
    plan = sellerIdOrData.plan || sellerIdOrData.tier || 'pro'
    promoCredits = sellerIdOrData.promoCredits
  }

  if (!sellerId) return { error: 'Seller ID required' }

  const normalizedTier =
    plan === 'pro_max'
      ? 'pro_max'
      : plan === 'professional' || plan === 'pro' || plan === 'standard'
      ? 'pro'
      : 'free'

  const giftedCreditsSnapshot =
    typeof promoCredits === 'number' && promoCredits > 0
      ? promoCredits
      : normalizedTier === 'pro_max'
      ? 75
      : normalizedTier === 'pro'
      ? 25
      : 5

  const { error: planErr } = await adminDb
    .from('profiles')
    .update({
      seller_plan: normalizedTier,
      subscription_tier: normalizedTier === 'free' ? 'free' : 'pro',
      subscription_plan:
        normalizedTier === 'pro_max'
          ? 'pro_max'
          : normalizedTier === 'pro'
          ? 'professional'
          : 'free',
      max_listings: 9999,
      listing_credits: giftedCreditsSnapshot,
      max_images_per_listing:
        normalizedTier === 'pro_max' ? 25 : normalizedTier === 'pro' ? 20 : 10,
      updated_at: new Date().toISOString(),
    })
    .eq('id', sellerId)

  if (planErr) {
    return { error: planErr.message }
  }

  await adminDb.from('audit_events').insert({
    actor_id: user.id,
    action: 'admin_updated_seller_subscription',
    target_type: 'profile',
    target_id: sellerId,
    result: normalizedTier,
    metadata: {
      plan: normalizedTier,
      gifted_listings: giftedCreditsSnapshot,
      max_listings: 9999,
    },
  })

  revalidatePath('/admin/techpass')
  revalidatePath('/admin/users')
  revalidatePath('/admin')
  revalidatePath('/seller/subscription')
  revalidatePath('/seller/listings')
  revalidatePath('/seller/listings/new')
  return { success: true }
}

export async function adminGiftListingCredits(input: {
  sellerId: string
  creditsToAdd: number
  reason?: string
}): Promise<{ success?: boolean; error?: string; creditsAdded?: number }> {
  try {
    const { user, adminDb } = await requireAdmin()
    const sellerId = String(input.sellerId || '').trim()
    const creditsAdded = Math.floor(Number(input.creditsToAdd || 0))
    const reason =
      String(input.reason || '').trim() || 'Complimentary extra listings gift from BenchTech'

    if (!sellerId) {
      return { error: 'Seller ID is required.' }
    }
    if (!Number.isFinite(creditsAdded) || creditsAdded < 1 || creditsAdded > 500) {
      return { error: 'Gift amount must be between 1 and 500 listing credits.' }
    }

    const { data: prof } = await adminDb
      .from('profiles')
      .select('id, listing_credits')
      .eq('id', sellerId)
      .maybeSingle()

    if (!prof) {
      return { error: 'Seller profile not found.' }
    }

    const now = new Date().toISOString()
    await adminDb.from('audit_events').insert({
      actor_id: user.id,
      action: 'admin_gifted_listing_credits',
      target_type: 'listing_credits',
      target_id: sellerId,
      result: 'gifted',
      metadata: {
        credits_added: creditsAdded,
        reason,
        gifted_by: user.id,
        gifted_at: now,
      },
    })

    await adminDb
      .from('profiles')
      .update({
        listing_credits: Number(prof.listing_credits || 0) + creditsAdded,
        updated_at: now,
      })
      .eq('id', sellerId)

    revalidatePath('/admin/techpass')
    revalidatePath('/admin/users')
    revalidatePath('/seller/listings')
    revalidatePath('/seller/listings/new')
    revalidatePath('/seller/bulk-upload')
    revalidatePath('/seller/wallet')
    revalidatePath('/seller/subscription')

    return { success: true, creditsAdded }
  } catch (err: unknown) {
    return {
      error: err instanceof Error ? err.message : 'Failed to gift listing credits.',
    }
  }
}