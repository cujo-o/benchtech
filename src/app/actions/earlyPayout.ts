'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getAdminDb } from '@/lib/supabase/admin'
import { computeSellerReputation } from '@/lib/reputation/engine'
import { offsetPendingSellerClawbacks } from '@/lib/payments/tieredDeliverySettlement'

/**
 * Tier-gated early payout action (Bug #1 fix).
 * Strictly enforces official BenchTech T1 / T2 / T3 settlement rules server-side:
 *  - T1 (Developing Seller): 0% early payout — 100% held for the full 72-hour Buyer Protection window.
 *  - T2 (Established Seller): up to 50% released on verified delivery (remaining 50% after 72 hours).
 *  - T3 (Trusted Seller): up to 100% released on verified delivery.
 * Note: T2/T3 settlements now trigger automatically upon verified delivery; this endpoint
 * remains strictly tier-gated as a server-side safeguard so T1 sellers can never bypass holds.
 */
export async function requestEarlyPayout(orderId: string, percentage: 50 | 100) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) return { success: false, error: 'Authentication required' }

  const adminClient = getAdminDb()

  const [{ data: order, error }, sellerRep] = await Promise.all([
    adminClient
      .from('orders')
      .select('*')
      .eq('id', orderId)
      .single(),
    computeSellerReputation(user.id, { bypassCache: true }),
  ])

  if (error || !order) return { success: false, error: 'Order not found' }
  if (order.seller_id !== user.id) return { success: false, error: 'Unauthorized' }

  const allowedImmediatePercent = sellerRep.tierDef.immediatePercent
  if (allowedImmediatePercent <= 0) {
    return {
      success: false,
      error:
        'Early settlement is not available for T1 – Developing Sellers. Funds release automatically after the 72-hour Buyer Protection period.',
    }
  }

  if (percentage > allowedImmediatePercent) {
    return {
      success: false,
      error: `${sellerRep.tierDef.fullLabel} accounts may release at most ${allowedImmediatePercent}% upon verified delivery.`,
    }
  }

  if (order.delivery_status !== 'verified') {
    return {
      success: false,
      error: 'Settlement release requires verified delivery evidence.',
    }
  }

  const hasActiveDispute =
    order.dispute_status &&
    order.dispute_status !== 'none' &&
    order.dispute_status !== 'resolved' &&
    order.dispute_status !== 'closed'
  if (hasActiveDispute) {
    return {
      success: false,
      error: 'Cannot release early payout while a buyer dispute is open on this order.',
    }
  }

  if (order.early_payout_claimed || order.payout_status === 'paid') {
    return {
      success: false,
      error: 'Tier settlement release has already been processed for this order.',
    }
  }

  const netSellerPayout = Number(order.seller_payout || 0)
  if (netSellerPayout <= 0) {
    return { success: false, error: 'No eligible payout balance on this order.' }
  }

  const effectivePercent = Math.min(percentage, allowedImmediatePercent)
  const portion = Math.round((netSellerPayout * effectivePercent) / 100)
  const nowIso = new Date().toISOString()

  const { data: claimedOrder, error: claimErr } = await adminClient
    .from('orders')
    .update({
      early_payout_eligible: true,
      early_payout_claimed: true,
      early_payout_percentage: effectivePercent,
      payout_status: effectivePercent >= 100 ? 'paid' : 'on_hold',
      updated_at: nowIso,
    })
    .eq('id', orderId)
    .eq('seller_id', user.id)
    .or('early_payout_claimed.is.null,early_payout_claimed.eq.false')
    .select('id')
    .maybeSingle()

  if (claimErr || !claimedOrder) {
    return {
      success: false,
      error: 'Early settlement was already processed for this order.',
    }
  }

  const orderRef = order.order_number || order.id.slice(0, 8)
  const { netCreditAmount, totalOffsetApplied } = await offsetPendingSellerClawbacks({
    sellerId: user.id,
    grossCreditAmount: portion,
    sourceOrderId: order.id,
    sourceOrderNumber: orderRef,
    actorId: user.id,
  })

  if (netCreditAmount > 0) {
    const { data: freshProfile } = await adminClient
      .from('profiles')
      .select('available_payout')
      .eq('id', user.id)
      .maybeSingle()

    const currentAvailable = Number(freshProfile?.available_payout || 0)
    await adminClient
      .from('profiles')
      .update({
        available_payout: currentAvailable + netCreditAmount,
        updated_at: nowIso,
      })
      .eq('id', user.id)
  }

  await adminClient.from('audit_events').insert({
    actor_id: user.id,
    action:
      effectivePercent >= 100
        ? 'tier_immediate_payout_released'
        : 'tier_partial_payout_released',
    target_type: 'order',
    target_id: order.id,
    result: effectivePercent >= 100 ? 'paid' : 'partial_50_paid',
    metadata: {
      seller_tier: sellerRep.tier,
      immediate_percent: effectivePercent,
      immediate_amount: portion,
      clawback_offset_applied: totalOffsetApplied,
      net_credited_to_wallet: netCreditAmount,
      released_at: nowIso,
    },
  })

  revalidatePath('/seller/wallet')
  revalidatePath('/seller/payouts')
  revalidatePath('/seller/dashboard')
  return { success: true, disburseAmount: netCreditAmount }
}
