'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getAdminDb } from '@/lib/supabase/admin'

/**
 * Executes Partial (50%) or Full (100%) early payout for an eligible verified order.
 * Uses conditional atomic claim guard & deterministic idempotency key to prevent double-claims,
 * and preserves orders.seller_payout so settled revenue reporting stays accurate.
 */
export async function requestEarlyPayout(orderId: string, percentage: 50 | 100) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) return { success: false, error: 'Authentication required' }

  const adminClient = getAdminDb()

  const { data: order, error } = await adminClient
    .from('orders')
    .select('*, seller:profiles!orders_seller_id_fkey(*)')
    .eq('id', orderId)
    .single()

  if (error || !order) return { success: false, error: 'Order not found' }
  if (order.seller_id !== user.id) return { success: false, error: 'Unauthorized' }

  if (order.delivery_status !== 'verified') {
    return {
      success: false,
      error: 'Early payout requires verified delivery evidence',
    }
  }

  const hasActiveDispute =
    order.dispute_status &&
    order.dispute_status !== 'none' &&
    order.dispute_status !== 'resolved'
  if (hasActiveDispute) {
    return {
      success: false,
      error: 'Cannot claim early payout on disputed orders',
    }
  }

  if (order.early_payout_claimed) {
    return {
      success: false,
      error: 'Early payout has already been drawn for this order',
    }
  }

  const netSellerPayout = Number(order.seller_payout || 0)
  if (netSellerPayout <= 0) {
    return { success: false, error: 'No eligible payout balance on this order' }
  }

  const portion =
    percentage === 100 ? netSellerPayout : Math.round(netSellerPayout * 0.5)
  const earlyDisbursementFee = Math.round(portion * 0.02)
  const disburseAmount = Math.max(0, portion - earlyDisbursementFee)
  const nowIso = new Date().toISOString()

  // Conditional atomic update so concurrent calls cannot double-claim
  const { data: claimedOrder, error: claimErr } = await adminClient
    .from('orders')
    .update({
      early_payout_claimed: true,
      early_payout_percentage: percentage,
      payout_status: percentage === 100 ? 'paid' : 'on_hold',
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
      error: 'Early payout was already processed for this order.',
    }
  }

  // Credit seller profile available_payout
  const { data: freshProfile } = await adminClient
    .from('profiles')
    .select('available_payout')
    .eq('id', user.id)
    .maybeSingle()

  const currentAvailable = Number(freshProfile?.available_payout || 0)
  await adminClient
    .from('profiles')
    .update({
      available_payout: currentAvailable + disburseAmount,
      updated_at: nowIso,
    })
    .eq('id', user.id)

  // Deterministic idempotency key (no Date.now())
  await adminClient.from('financial_ledger').insert({
    order_id: order.id,
    seller_id: user.id,
    transaction_type: 'payout_disbursed',
    account: 'seller_payable',
    entry_type: 'debit',
    amount: disburseAmount,
    idempotency_key: `early_payout_${percentage}_${order.id}`,
    reference: `EARLY-${percentage}-${order.order_number || order.id.slice(0, 8)}`,
  })

  await adminClient.from('audit_events').insert({
    actor_id: user.id,
    action: 'PAYOUT_PAID',
    target_type: 'order',
    target_id: order.id,
    result: percentage === 100 ? 'paid' : 'partial',
    metadata: {
      early_payout: true,
      percentage,
      portion,
      fee: earlyDisbursementFee,
      disbursed: disburseAmount,
    },
  })

  revalidatePath('/seller/wallet')
  revalidatePath('/seller/payouts')
  revalidatePath('/seller/dashboard')
  return { success: true, disburseAmount }
}
