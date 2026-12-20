import { getAdminDb } from '@/lib/supabase/admin'
import { sendOrderStatusNotificationEmail } from '@/lib/notifications/orderEmail'
import { notifyAdminsOfOperationalAlert } from '@/lib/notifications/adminEmail'
import { offsetPendingSellerClawbacks } from '@/lib/payments/tieredDeliverySettlement'

export interface LifecycleMaintenanceResult {
  maturedPayoutsReleased: number
  maturedPayoutsTotalNaira: number
  slaBreachesFlagged: number
  subscriptionsDowngraded: number
  timestamp: string
}

/**
 * Shared, idempotent marketplace lifecycle maintenance runner:
 *  1. Auto-releases matured 72-hour Buyer Protection holds for undisputed orders
 *     (atomic status guard prevents double-crediting even on concurrent runs).
 *  2. Flags paid unshipped orders exceeding the 24-hour seller fulfilment SLA (once per order).
 *  3. Downgrades expired paid Pro / Pro Max subscriptions back to Free without ever
 *     deleting or hiding existing live listings or open orders.
 */
export async function runMarketplaceLifecycleMaintenance(): Promise<LifecycleMaintenanceResult> {
  const adminDb = getAdminDb()
  const now = new Date()
  const nowIso = now.toISOString()

  let maturedPayoutsReleased = 0
  let maturedPayoutsTotalNaira = 0
  let slaBreachesFlagged = 0
  let subscriptionsDowngraded = 0

  /* =========================================================================
     1. AUTO-RELEASE MATURED 72-HOUR BUYER PROTECTION HOLDS (UNDISPUTED ONLY)
     ========================================================================= */
  const { data: maturedCandidates } = await adminDb
    .from('orders')
    .select(
      'id, order_number, seller_id, seller_payout, payout_status, dispute_status, protection_ends_at, early_payout_claimed, early_payout_percentage'
    )
    .eq('delivery_status', 'verified')
    .in('payout_status', ['on_hold', 'eligible'])
    .lt('protection_ends_at', nowIso)
    .not('order_status', 'in', '("cancelled","refunded")')
    .limit(100)

  if (maturedCandidates && maturedCandidates.length > 0) {
    const candidateIds = maturedCandidates.map((o) => o.id)
    const { data: activeDisputes } = await adminDb
      .from('disputes')
      .select('order_id, status')
      .in('order_id', candidateIds)
      .in('status', [
        'opened',
        'awaiting_buyer_evidence',
        'awaiting_seller_response',
        'under_review',
        'escalated',
      ])

    const disputedOrderIds = new Set((activeDisputes || []).map((d) => d.order_id))

    for (const order of maturedCandidates) {
      const disputeVal = String(order.dispute_status || 'none').toLowerCase()
      const hasDisputeStatus =
        disputeVal !== '' &&
        disputeVal !== 'none' &&
        disputeVal !== 'resolved' &&
        disputeVal !== 'closed'

      if (hasDisputeStatus || disputedOrderIds.has(order.id)) {
        continue
      }

      // Atomic transition: only succeeds once even under concurrent invocations
      const { data: claimed } = await adminDb
        .from('orders')
        .update({
          payout_status: 'paid',
          order_status: 'completed',
          status: 'completed',
          updated_at: nowIso,
        })
        .eq('id', order.id)
        .in('payout_status', ['on_hold', 'eligible'])
        .select(
          'id, order_number, seller_id, seller_payout, early_payout_claimed, early_payout_percentage'
        )
        .maybeSingle()

      if (!claimed) continue

      const fullPayout = Math.max(0, Number(claimed.seller_payout || 0))
      const alreadyReleasedPct = claimed.early_payout_claimed
        ? Math.min(100, Math.max(0, Number(claimed.early_payout_percentage || 0)))
        : 0
      const alreadyReleasedAmount = Math.round((fullPayout * alreadyReleasedPct) / 100)
      const payoutAmount = Math.max(0, fullPayout - alreadyReleasedAmount)
      if (payoutAmount > 0 && claimed.seller_id) {
        const orderRefForOffset =
          claimed.order_number || `SB-${claimed.id.slice(0, 8).toUpperCase()}`
        const { netCreditAmount } = await offsetPendingSellerClawbacks({
          sellerId: claimed.seller_id,
          grossCreditAmount: payoutAmount,
          sourceOrderId: claimed.id,
          sourceOrderNumber: orderRefForOffset,
          actorId: claimed.seller_id,
        })

        if (netCreditAmount > 0) {
          const { data: sellerProf } = await adminDb
            .from('profiles')
            .select('available_payout')
            .eq('id', claimed.seller_id)
            .maybeSingle()

          const nextBalance = Number(sellerProf?.available_payout || 0) + netCreditAmount
          await adminDb
            .from('profiles')
            .update({
              available_payout: nextBalance,
              updated_at: nowIso,
            })
            .eq('id', claimed.seller_id)
        }
      }

      await adminDb.from('audit_events').insert([
        {
          actor_id: claimed.seller_id,
          action: 'PROTECTION_EXPIRED',
          target_type: 'order',
          target_id: claimed.id,
          result: 'paid',
          metadata: {
            order_number: claimed.order_number,
            amount_released: payoutAmount,
            released_automatically: true,
          },
        },
        {
          actor_id: claimed.seller_id,
          action: 'auto_released_order_payout',
          target_type: 'order',
          target_id: claimed.id,
          result: 'paid',
          metadata: {
            order_number: claimed.order_number,
            seller_id: claimed.seller_id,
            amount: payoutAmount,
            released_at: nowIso,
          },
        },
      ])

      if (claimed.seller_id && payoutAmount > 0) {
        const orderRef =
          claimed.order_number || `SB-${claimed.id.slice(0, 8).toUpperCase()}`
        await sendOrderStatusNotificationEmail({
          recipientUserId: claimed.seller_id,
          orderId: claimed.id,
          orderNumber: orderRef,
          event: 'payout_released_seller',
          subject: `Payout Available: ₦${payoutAmount.toLocaleString()} for Order ${orderRef}`,
          headline: 'Buyer Protection Hold Completed — Funds Available',
          summary: `The 72-hour Buyer Protection inspection window for order ${orderRef} has completed with no active dispute. Your net proceeds have been credited to your withdrawable Seller Wallet balance.`,
          ctaPath: '/seller/wallet',
          ctaLabel: 'Open Seller Wallet',
          details: [
            { label: 'Net Payout Released', value: `₦${payoutAmount.toLocaleString()}` },
            { label: 'Status', value: 'Available for Bank Withdrawal' },
          ],
        })
      }

      maturedPayoutsReleased += 1
      maturedPayoutsTotalNaira += payoutAmount
    }
  }

  /* =========================================================================
     2. 24-HOUR SELLER FULFILMENT SLA BREACH ALERTS (IDEMPOTENT PER ORDER)
     ========================================================================= */
  const slaCutoffIso = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString()

  const { data: overdueOrders } = await adminDb
    .from('orders')
    .select('id, order_number, seller_id, buyer_id, total_amount, amount, order_status, created_at')
    .eq('payment_status', 'verified')
    .eq('delivery_status', 'not_delivered')
    .in('order_status', ['paid', 'confirmed', 'in_escrow'])
    .lt('created_at', slaCutoffIso)
    .limit(50)

  if (overdueOrders && overdueOrders.length > 0) {
    const overdueIds = overdueOrders.map((o) => o.id)
    const { data: priorBreaches } = await adminDb
      .from('audit_events')
      .select('target_id')
      .eq('action', 'seller_fulfilment_sla_breached')
      .in('target_id', overdueIds)

    const alreadyFlagged = new Set((priorBreaches || []).map((e) => e.target_id))

    for (const order of overdueOrders) {
      if (alreadyFlagged.has(order.id)) continue

      const orderRef = order.order_number || `SB-${order.id.slice(0, 8).toUpperCase()}`
      const orderAmount = Number(order.total_amount || order.amount || 0)

      await adminDb.from('audit_events').insert({
        actor_id: order.seller_id,
        action: 'seller_fulfilment_sla_breached',
        target_type: 'order',
        target_id: order.id,
        result: 'escalated',
        metadata: {
          order_number: orderRef,
          order_status: order.order_status,
          created_at: order.created_at,
          flagged_at: nowIso,
        },
      })

      try {
        await adminDb.from('support_tickets').insert({
          ticket_number: `SLA-${Date.now().toString(36).toUpperCase().slice(-6)}`,
          user_id: order.seller_id,
          order_id: order.id,
          category: 'orders_payments',
          queue: 'delivery_operations',
          priority: 'P2',
          status: 'open',
          subject: `24h Seller Fulfilment SLA Breached: ${orderRef}`,
          summary: `Paid order ${orderRef} (₦${orderAmount.toLocaleString()}) has remained undispatched for over 24 hours (current status: ${order.order_status}).`,
          next_action: 'Contact seller to confirm dispatch immediately or cancel & refund buyer.',
          escalated_to_human: true,
          created_at: nowIso,
          updated_at: nowIso,
        })
      } catch {}

      await notifyAdminsOfOperationalAlert({
        subject: `[BenchTech Ops] 24h Fulfilment SLA Breached — ${orderRef}`,
        headline: `Unshipped Paid Order Exceeded 24h SLA (${orderRef})`,
        summary: `Order ${orderRef} (₦${orderAmount.toLocaleString()}) was paid more than 24 hours ago and has not yet been dispatched. Please follow up with the seller or initiate buyer cancellation/refund.`,
        ctaPath: `/admin/orders/${order.id}`,
        ctaLabel: 'Inspect Order in Admin Console',
        targetId: order.id,
      })

      slaBreachesFlagged += 1
    }
  }

  /* =========================================================================
     3. NON-DESTRUCTIVE PRO / PRO MAX PLAN EXPIRY CONTINUITY (SCENARIO #12)
        - Preserves ALL live listings, remaining listing credits, and open orders.
        - Reverts commission tier to Free (7%) & pauses Pro-only tools until renewal.
        - Skips Admin accounts and admin-gifted plans with NULL expiry.
     ========================================================================= */
  const { data: expiredSellers } = await adminDb
    .from('profiles')
    .select('id, full_name, business_name, seller_plan, subscription_expires_at, is_admin, role')
    .in('seller_plan', ['pro', 'pro_max'])
    .not('subscription_expires_at', 'is', null)
    .lt('subscription_expires_at', nowIso)
    .limit(100)

  if (expiredSellers && expiredSellers.length > 0) {
    for (const seller of expiredSellers) {
      if (seller.is_admin === true || seller.role === 'admin') continue

      const { data: downgraded } = await adminDb
        .from('profiles')
        .update({
          seller_plan: 'free',
          subscription_tier: 'free',
          subscription_plan: 'free',
          max_images_per_listing: 10,
          updated_at: nowIso,
        })
        .eq('id', seller.id)
        .in('seller_plan', ['pro', 'pro_max'])
        .select('id')
        .maybeSingle()

      if (!downgraded) continue

      await adminDb.from('audit_events').insert({
        actor_id: seller.id,
        action: 'seller_subscription_expired_downgrade',
        target_type: 'subscription',
        target_id: seller.id,
        result: 'downgraded_to_free',
        metadata: {
          previous_plan: seller.seller_plan,
          expired_at: seller.subscription_expires_at,
          downgraded_at: nowIso,
          listings_preserved: true,
          open_orders_preserved: true,
        },
      })

      subscriptionsDowngraded += 1
    }
  }

  return {
    maturedPayoutsReleased,
    maturedPayoutsTotalNaira,
    slaBreachesFlagged,
    subscriptionsDowngraded,
    timestamp: nowIso,
  }
}
