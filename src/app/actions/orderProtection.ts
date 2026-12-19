'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getAdminDb } from '@/lib/supabase/admin'
import { restoreOrderInventoryStock } from '@/lib/inventory/stockSafety'
import { getPlatformPolicyConfig } from '@/lib/platformSettings'

/**
 * Buyer confirms physical receipt of the device upon in-person meetup or delivery.
 * Starts the official configurable buyer-protection window (Payment + Delivery Spec §15).
 */
export async function confirmOrderDelivery(orderId: string) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { success: false, error: 'Authentication required' }

  const adminClient = getAdminDb()

  const [{ data: order }, policy] = await Promise.all([
    adminClient
      .from('orders')
      .select(
        'id, buyer_id, seller_id, order_status, delivery_status, protection_days, seller_payout'
      )
      .eq('id', orderId)
      .single(),
    getPlatformPolicyConfig(),
  ])

  if (!order) return { success: false, error: 'Order not found' }
  if (order.buyer_id !== user.id) {
    return {
      success: false,
      error: 'Only the buyer can confirm physical receipt',
    }
  }
  if (order.order_status === 'cancelled' || order.order_status === 'refunded') {
    return {
      success: false,
      error: 'Cannot confirm delivery on a cancelled or refunded order.',
    }
  }
  if (order.delivery_status === 'verified') {
    return { success: true }
  }
  if (
    !['dispatched', 'picked_up', 'in_transit', 'arrived'].includes(
      String(order.delivery_status || '')
    )
  ) {
    return {
      success: false,
      error:
        'Delivery can only be confirmed after the seller has marked the order ready or dispatched.',
    }
  }

  const verifiedAt = new Date()
  const protectionDays = Number(
    order.protection_days || policy.buyerProtectionDays || 3
  )
  const protectionEndsAt = new Date(
    verifiedAt.getTime() + protectionDays * 24 * 60 * 60 * 1000
  )

  const { error } = await adminClient
    .from('orders')
    .update({
      order_status: 'delivered',
      delivery_status: 'verified',
      delivered_at: verifiedAt.toISOString(),
      delivery_verified_at: verifiedAt.toISOString(),
      protection_days: protectionDays,
      protection_ends_at: protectionEndsAt.toISOString(),
      payout_status: 'on_hold',
      updated_at: verifiedAt.toISOString(),
    })
    .eq('id', orderId)

  if (error) return { success: false, error: error.message }

  await adminClient.from('audit_events').insert([
    {
      actor_id: user.id,
      action: 'DELIVERY_VERIFIED',
      target_type: 'order',
      target_id: orderId,
      result: 'verified',
      metadata: { confirmed_by: 'buyer', verified_at: verifiedAt.toISOString() },
    },
    {
      actor_id: user.id,
      action: 'BUYER_PROTECTION_STARTED',
      target_type: 'order',
      target_id: orderId,
      result: 'active',
      metadata: {
        protection_days: protectionDays,
        protection_ends_at: protectionEndsAt.toISOString(),
      },
    },
  ])

  revalidatePath(`/orders/${orderId}`)
  revalidatePath('/orders')
  revalidatePath('/seller/wallet')
  revalidatePath('/seller/orders')
  return { success: true }
}

/**
 * Buyer cancels an unshipped paid order and records a refund queue entry.
 */
export async function cancelUnshippedBuyerOrder(orderId: string) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { success: false, error: 'Authentication required' }

  const adminClient = getAdminDb()
  const { data: order } = await adminClient
    .from('orders')
    .select(
      'id, order_number, buyer_id, seller_id, amount, total_amount, order_status, delivery_status, payment_reference'
    )
    .eq('id', orderId)
    .maybeSingle()

  if (!order) return { success: false, error: 'Order not found' }
  if (order.buyer_id !== user.id) {
    return { success: false, error: 'Unauthorized' }
  }
  if (
    ['dispatched', 'picked_up', 'in_transit', 'arrived', 'verified'].includes(
      String(order.delivery_status || '')
    )
  ) {
    return {
      success: false,
      error:
        'This order has already been dispatched. Open a dispute or support ticket if you need assistance.',
    }
  }
  if (order.order_status === 'cancelled' || order.order_status === 'refunded') {
    return { success: true }
  }

  const nowIso = new Date().toISOString()
  await adminClient
    .from('orders')
    .update({
      order_status: 'cancelled',
      status: 'cancelled',
      delivery_status: 'not_delivered',
      payout_status: 'cancelled',
      updated_at: nowIso,
    })
    .eq('id', orderId)

  const refundAmount = Number(order.total_amount || order.amount || 0)
  try {
    await adminClient.from('refunds').insert({
      refund_number: `RF-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`,
      order_id: orderId,
      buyer_id: user.id,
      seller_id: order.seller_id,
      amount: refundAmount,
      status: 'requested',
      reason: 'Buyer cancelled before dispatch',
      created_at: nowIso,
      updated_at: nowIso,
    })
  } catch {}

  try {
    await restoreOrderInventoryStock({
      orderId,
      actorId: user.id,
      reason: 'buyer_cancelled_before_dispatch',
    })
  } catch {}

  await adminClient.from('audit_events').insert({
    actor_id: user.id,
    action: 'buyer_cancelled_unshipped_order',
    target_type: 'order',
    target_id: orderId,
    result: 'cancelled',
    metadata: {
      order_number: order.order_number,
      payment_reference: order.payment_reference,
      refund_amount: refundAmount,
    },
  })

  revalidatePath(`/orders/${orderId}`)
  revalidatePath('/orders')
  revalidatePath('/seller/orders')
  revalidatePath('/admin/orders')
  return { success: true }
}
