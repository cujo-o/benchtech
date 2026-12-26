'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getAdminDb } from '@/lib/supabase/admin'
import { invalidateSellerReputationCache } from '@/lib/reputation/engine'

export interface SubmitOrderReviewResult {
  success?: boolean
  error?: string
  review?: {
    rating: number
    comment: string
    createdAt: string
  }
}

/**
 * Verified-purchase-only buyer review submission for a delivered order.
 * Feeds directly into Seller Reputation (Customer Satisfaction + T3 qualification),
 * /seller/reviews, and public seller storefronts.
 */
export async function submitOrderReviewAction(input: {
  orderId: string
  rating: number
  comment: string
}): Promise<SubmitOrderReviewResult> {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return { error: 'Please sign in to review your order.' }
    }

    const orderId = String(input.orderId || '').trim()
    const rating = Math.round(Number(input.rating || 0))
    const comment = String(input.comment || '').trim().slice(0, 800)

    if (!orderId) {
      return { error: 'Missing order reference.' }
    }
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return { error: 'Please select a star rating from 1 to 5.' }
    }
    if (comment.length < 5) {
      return { error: 'Please write a short review (at least 5 characters).' }
    }

    const adminDb = getAdminDb()

    const [{ data: order }, { data: existingReview }] = await Promise.all([
      adminDb
        .from('orders')
        .select('id, buyer_id, seller_id, order_number, delivery_status, order_status')
        .eq('id', orderId)
        .maybeSingle(),
      adminDb
        .from('audit_events')
        .select('id')
        .eq('action', 'buyer_submitted_review')
        .eq('target_id', orderId)
        .limit(1)
        .maybeSingle(),
    ])

    if (!order) {
      return { error: 'Order not found.' }
    }
    if (order.buyer_id !== user.id) {
      return { error: 'Only the verified buyer of this order can submit a review.' }
    }
    if (order.order_status === 'cancelled' || order.order_status === 'refunded') {
      return { error: 'Cancelled or refunded orders cannot be reviewed.' }
    }

    const isDelivered =
      order.delivery_status === 'verified' ||
      order.order_status === 'delivered' ||
      order.order_status === 'completed'

    if (!isDelivered) {
      return { error: 'You can review this order once delivery is verified.' }
    }
    if (existingReview) {
      return { error: 'You have already submitted a verified review for this order.' }
    }

    const now = new Date().toISOString()

    const { error: insertErr } = await adminDb.from('audit_events').insert({
      actor_id: user.id,
      action: 'buyer_submitted_review',
      target_type: 'order',
      target_id: order.id,
      result: `${rating}_stars`,
      metadata: {
        order_id: order.id,
        order_number: order.order_number || order.id.slice(0, 8),
        seller_id: order.seller_id,
        rating,
        comment,
        submitted_at: now,
      },
      created_at: now,
    })

    if (insertErr) {
      return { error: insertErr.message || 'Could not save your review. Please try again.' }
    }

    if (order.seller_id) {
      invalidateSellerReputationCache(order.seller_id)
      revalidatePath(`/sellers/${order.seller_id}`)
    }

    revalidatePath(`/orders/${order.id}`)
    revalidatePath('/sellers')
    revalidatePath('/seller/reviews')
    revalidatePath('/seller/reputation')
    revalidatePath('/seller/dashboard')

    return {
      success: true,
      review: { rating, comment, createdAt: now },
    }
  } catch (err: unknown) {
    return {
      error: err instanceof Error ? err.message : 'Could not submit review right now.',
    }
  }
}
