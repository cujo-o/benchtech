import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import {
  getAdminDb,
  isAdminProfile,
  stripSensitiveSpecs,
} from '@/lib/supabase/admin'
import {
  confirmOrderDelivery,
  cancelUnshippedBuyerOrder,
} from '@/app/actions/orderProtection'
import { Navbar } from '@/components/Navbar'
import { OrderReviewCard } from './OrderReviewCard'
import { formatSpecLabel } from '@/lib/specs/categorySpecs'
import { resolveOrderItemsForOrder } from '@/lib/orders/resolveOrderItems'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  CheckCircle2,
  Package,
  Truck,
  ShieldCheck,
  Clock,
  MapPin,
  Store,
  ArrowLeft,
  Lock,
  AlertTriangle,
  Cpu,
  RotateCcw,
  Phone,
  Scale,
} from 'lucide-react'

export const dynamic = 'force-dynamic'

export default async function OrderDetailsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ dispute?: string }>
}) {
  const [{ id }, sp] = await Promise.all([params, searchParams])
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect(`/login?next=/orders/${id}`)
  }

  const adminDb = getAdminDb()

  const [
    { data: order },
    { data: viewerProfile },
    { data: checkoutAudit },
    { data: orderDispute },
    { data: orderRefund },
    { data: reviewAuditEvents },
  ] = await Promise.all([
    adminDb
      .from('orders')
      .select(
        `
        *,
        product:products(*, profiles!products_seller_id_fkey(id, business_name, full_name, district, tech_trust_status)),
        seller:profiles!orders_seller_id_fkey(id, business_name, full_name, district, tech_trust_status)
      `
      )
      .eq('id', id)
      .maybeSingle(),
    adminDb
      .from('profiles')
      .select('role, roles, is_admin')
      .eq('id', user.id)
      .maybeSingle(),
    adminDb
      .from('audit_events')
      .select('metadata')
      .eq('target_id', id)
      .eq('action', 'order_checkout_completed')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    adminDb
      .from('disputes')
      .select('id, case_number, status')
      .eq('order_id', id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    adminDb
      .from('refunds')
      .select('id, status, amount')
      .eq('order_id', id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    adminDb
      .from('audit_events')
      .select('action, metadata, created_at')
      .eq('target_id', id)
      .in('action', ['buyer_submitted_review', 'seller_review_reply'])
      .order('created_at', { ascending: false })
      .limit(5),
  ])

  if (!order) {
    notFound()
  }

  const isAdmin = isAdminProfile(viewerProfile)
  const isBuyer = order.buyer_id === user.id
  const isSeller = order.seller_id === user.id

  if (!isBuyer && !isSeller && !isAdmin) {
    redirect('/orders')
  }

  // Hydrate full item list:
  // 1. Check audit manifest by order ID or payment_reference
  // 2. Fetch referenced product IDs OR bounded catalog candidates if legacy multi-item order (total > primary price)
  let resolvedAuditItems: Array<Record<string, unknown>> | undefined = Array.isArray(
    checkoutAudit?.metadata?.items
  )
    ? checkoutAudit.metadata.items
    : undefined

  if (!resolvedAuditItems && order.payment_reference) {
    const { data: refAudit } = await adminDb
      .from('audit_events')
      .select('metadata')
      .eq('target_id', order.payment_reference)
      .eq('action', 'order_checkout_completed')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (Array.isArray(refAudit?.metadata?.items)) {
      resolvedAuditItems = refAudit.metadata.items
    }
  }

  const orderGrossVal = Number(order.total_amount || order.amount || 0)
  const primaryProdPrice = Number(order.product?.price || 0)
  let catalogProductsForOrder: Array<Record<string, unknown>> = []

  if (resolvedAuditItems && resolvedAuditItems.length > 0) {
    const itemIds = Array.from(
      new Set(
        resolvedAuditItems
          .map((i) => String(i.id || '').trim())
          .filter(Boolean)
      )
    )
    if (itemIds.length > 0) {
      const { data: itemProds } = await adminDb
        .from('products')
        .select(
          'id, title, price, condition, brand, model, category, images, specs, seller_id, profiles!products_seller_id_fkey(id, business_name, full_name, district, tech_trust_status)'
        )
        .in('id', itemIds)
      catalogProductsForOrder = (itemProds || []) as Array<Record<string, unknown>>
    }
  } else if (orderGrossVal > primaryProdPrice && primaryProdPrice > 0) {
    const { data: candidateProds } = await adminDb
      .from('products')
      .select(
        'id, title, price, condition, brand, model, category, images, specs, seller_id, profiles!products_seller_id_fkey(id, business_name, full_name, district, tech_trust_status)'
      )
      .order('created_at', { ascending: false })
      .limit(250)
    catalogProductsForOrder = (candidateProds || []) as Array<Record<string, unknown>>
  }

  // Also fetch sibling orders from the same multi-seller Paystack checkout (if any)
  let siblingOrders: Array<{
    id: string
    order_number?: string | null
    total_amount?: number | null
    product?: { title?: string | null } | null
  }> = []

  if (order.payment_reference) {
    const { data: siblings } = await adminDb
      .from('orders')
      .select('id, order_number, total_amount, product:products(title)')
      .eq('payment_reference', order.payment_reference)
      .eq('buyer_id', order.buyer_id)
      .neq('id', order.id)
      .limit(10)

    siblingOrders = (siblings || []).map((s) => ({
      id: s.id,
      order_number: s.order_number,
      total_amount: s.total_amount,
      product: Array.isArray(s.product) ? s.product[0] : s.product,
    }))
  }

  const purchasedItems = resolveOrderItemsForOrder({
    order,
    auditItems: resolvedAuditItems,
    allCatalogProducts: catalogProductsForOrder,
  })

  const isCancelled = order.order_status === 'cancelled'
  const isRefunded = order.order_status === 'refunded'
  const isException = order.delivery_status === 'exception'
  const isDelivered =
    order.delivery_status === 'verified' ||
    order.order_status === 'delivered' ||
    order.order_status === 'completed'
  const isDispatched =
    ['dispatched', 'picked_up', 'in_transit', 'arrived', 'verified'].includes(
      String(order.delivery_status || '')
    ) || isDelivered

  const protectionEndsDate = order.protection_ends_at
    ? new Date(order.protection_ends_at)
    : null
  const nowMs = Date.now()
  const protectionDaysLeft = protectionEndsDate
    ? Math.max(
        0,
        Math.ceil((protectionEndsDate.getTime() - nowMs) / (1000 * 60 * 60 * 24))
      )
    : 0
  const isProtectionActive =
    isDelivered &&
    !isCancelled &&
    !isRefunded &&
    (!protectionEndsDate || protectionEndsDate.getTime() > nowMs) &&
    (order.payout_status !== 'paid' || Boolean(order.early_payout_claimed))

  async function handleBuyerConfirmDelivery(): Promise<void> {
    'use server'
    await confirmOrderDelivery(id)
  }

  async function handleBuyerCancelOrder(): Promise<void> {
    'use server'
    await cancelUnshippedBuyerOrder(id)
  }

  const reviewEv = (reviewAuditEvents || []).find(
    (e) => e.action === 'buyer_submitted_review'
  )
  const replyEv = (reviewAuditEvents || []).find(
    (e) => e.action === 'seller_review_reply'
  )
  const existingReview = reviewEv
    ? {
        rating: Math.max(
          1,
          Math.min(5, Number((reviewEv.metadata as Record<string, unknown> | null)?.rating || 5))
        ),
        comment: String(
          (reviewEv.metadata as Record<string, unknown> | null)?.comment ||
            'Verified delivery completed smoothly.'
        ),
        createdAt: reviewEv.created_at,
        sellerReply: replyEv
          ? String((replyEv.metadata as Record<string, unknown> | null)?.replyText || '') || null
          : null,
      }
    : null

  const sellerProfileObj = Array.isArray(order.seller) ? order.seller[0] : order.seller
  const sellerDisplayName =
    sellerProfileObj?.business_name ||
    sellerProfileObj?.full_name ||
    purchasedItems[0]?.seller_name ||
    'Seller'

  const orderRef =
    order.order_number || order.payment_reference || order.id.slice(0, 8)
  const totalAmount = Number(order.total_amount || order.amount || 0)
  const totalUnits = purchasedItems.reduce((sum, i) => sum + i.quantity, 0)

  const STAGES = [
    { key: 'placed', label: 'Paid', done: true, icon: CheckCircle2 },
    {
      key: 'preparing',
      label: 'Preparing',
      done: !isCancelled && !isRefunded,
      icon: Package,
    },
    {
      key: 'dispatched',
      label:
        order.delivery_status === 'arrived' ||
        order.delivery_status === 'evidence_received' ||
        order.order_status === 'arrived'
          ? 'Arrived'
          : order.delivery_status === 'in_transit' ||
            order.order_status === 'in_transit'
          ? 'In Transit'
          : 'Dispatched',
      done: isDispatched,
      icon: Truck,
    },
    {
      key: 'delivered',
      label: 'Verified',
      done: isDelivered,
      icon: ShieldCheck,
    },
  ]

  return (
    <div className="min-h-dvh bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      <Navbar />

      <main className="max-w-4xl w-full mx-auto px-3.5 sm:px-6 py-5 sm:py-10 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            href={isSeller && !isBuyer ? '/seller/orders' : '/orders'}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-400 py-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{isSeller && !isBuyer ? 'Back to Seller Orders' : 'Back to My Orders'}</span>
          </Link>

          <Link
            href="/help"
            className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline py-1"
          >
            Need Help with This Order?
          </Link>
        </div>

        {sp?.dispute === 'created' && (
          <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 font-semibold flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <Scale className="w-4 h-4 text-amber-600 shrink-0" />
              Dispute opened — seller payout is now frozen pending evidence review.
            </span>
            {orderDispute && (
              <Link
                href={`/disputes/${orderDispute.id}`}
                className="underline font-bold"
              >
                View Case {orderDispute.case_number}
              </Link>
            )}
          </div>
        )}

        {/* 1. Order Reference & Total Banner */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-slate-400 font-semibold">
                Order Reference:
              </span>
              <span className="font-mono font-black text-base sm:text-lg text-slate-900 dark:text-white">
                {orderRef}
              </span>
              <Badge
                className={`text-[10px] font-bold uppercase ${
                  isCancelled || isRefunded || isException
                    ? 'bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300'
                    : isDelivered
                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                    : 'bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300'
                }`}
              >
                {isException
                  ? 'Delivery Exception'
                  : order.order_status || order.status || 'Paid'}
              </Badge>
            </div>
            <p className="text-xs text-slate-400">
              Placed on{' '}
              {new Date(order.created_at).toLocaleDateString('en-NG', {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              })}{' '}
              • {purchasedItems.length}{' '}
              {purchasedItems.length === 1 ? 'Product' : 'Products'} ({totalUnits}{' '}
              {totalUnits === 1 ? 'Unit' : 'Units'})
            </p>
          </div>

          <div className="sm:text-right">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
              Total Amount Paid
            </span>
            <span className="text-xl sm:text-2xl font-black text-blue-600 dark:text-blue-400">
              ₦{totalAmount.toLocaleString()}
            </span>
          </div>
        </div>

        {/* Linked sibling orders from the same multi-seller checkout */}
        {siblingOrders.length > 0 && (
          <div className="bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 rounded-2xl p-4 space-y-2.5">
            <p className="text-xs font-bold text-blue-900 dark:text-blue-200">
              Other items from this checkout (fulfilled by separate sellers):
            </p>
            <div className="flex flex-wrap gap-2">
              {siblingOrders.map((sib) => (
                <Link
                  key={sib.id}
                  href={`/orders/${sib.id}`}
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-800 text-xs font-bold text-slate-800 dark:text-slate-100 hover:border-blue-500 transition-colors"
                >
                  <span className="font-mono text-blue-600 dark:text-blue-400">
                    {sib.order_number || sib.id.slice(0, 8)}
                  </span>
                  <span className="truncate max-w-[180px]">
                    {sib.product?.title || 'Hardware Order'}
                  </span>
                  <span className="text-slate-400">
                    ₦{Number(sib.total_amount || 0).toLocaleString()}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        )}

        {/* 2. Order Delivery Progress */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-black uppercase tracking-wider text-slate-400">
              Order Delivery Progress
            </h2>
            {order.courier_name && (
              <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <Truck className="w-3.5 h-3.5 text-sky-600" />
                <span className="font-bold">{order.courier_name}</span>
                {order.courier_phone && (
                  <a
                    href={`tel:${order.courier_phone}`}
                    className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 font-bold hover:underline"
                  >
                    <Phone className="w-3 h-3" />
                    <span>{order.courier_phone}</span>
                  </a>
                )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-4 gap-2 text-center">
            {STAGES.map((st) => {
              const Icon = st.icon
              return (
                <div key={st.key} className="flex flex-col items-center gap-2">
                  <div
                    className={`w-10 h-10 rounded-full flex items-center justify-center border-2 transition ${
                      st.done
                        ? 'bg-emerald-500/15 border-emerald-500 text-emerald-500'
                        : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-400'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <span
                    className={`text-[11px] sm:text-xs font-bold ${
                      st.done
                        ? 'text-slate-900 dark:text-white'
                        : 'text-slate-400'
                    }`}
                  >
                    {st.label}
                  </span>
                </div>
              )
            })}
          </div>

          {isCancelled || isRefunded ? (
            <div className="p-4 rounded-2xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 font-semibold flex flex-wrap items-center justify-between gap-3">
              <span className="flex items-center gap-2.5">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  This order has been {order.order_status}. No further delivery action is required.
                </span>
              </span>
              {orderRefund && (
                <Link href={`/refunds/${orderRefund.id}`}>
                  <Button size="sm" variant="outline" className="text-xs font-bold rounded-xl h-9">
                    Track Refund
                  </Button>
                </Link>
              )}
            </div>
          ) : isException ? (
            <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <p className="font-black flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>Delivery Exception Logged — Seller Payout On Hold</span>
                </p>
                <p className="text-amber-800 dark:text-amber-300">
                  {order.delivery_exception ||
                    'A delivery issue was recorded by the courier. Our team is reviewing next steps.'}
                </p>
              </div>
              {isBuyer && (
                <Link
                  href={
                    orderDispute
                      ? `/disputes/${orderDispute.id}`
                      : `/orders/${order.id}/dispute`
                  }
                  className="shrink-0"
                >
                  <Button
                    size="sm"
                    variant="outline"
                    className="text-xs font-bold rounded-xl h-10 border-amber-300 dark:border-amber-700"
                  >
                    {orderDispute ? `Open Case ${orderDispute.case_number}` : 'Open Dispute'}
                  </Button>
                </Link>
              )}
            </div>
          ) : !isDispatched ? (
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
              <div className="flex items-start gap-3">
                <Clock className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-bold text-slate-900 dark:text-white">
                    Awaiting Seller Dispatch in Abuja
                  </p>
                  <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
                    Payment is protected under Buyer Protection Hold. Once the seller submits pre-dispatch evidence and marks this order ready for pickup, delivery tracking and your private 6-digit Handover OTP will appear here.
                  </p>
                </div>
              </div>

              {isBuyer && (
                <form action={handleBuyerCancelOrder} className="shrink-0">
                  <Button
                    type="submit"
                    size="sm"
                    variant="outline"
                    className="text-xs font-bold rounded-xl h-10 px-4 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:text-red-600 gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Cancel Unshipped Order</span>
                  </Button>
                </form>
              )}
            </div>
          ) : !isDelivered ? (
            <div className="p-4 sm:p-5 rounded-2xl bg-blue-50/70 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
              <div className="space-y-1.5">
                <p className="font-black text-sm text-slate-900 dark:text-white flex items-center gap-2">
                  <Truck className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>
                    {order.delivery_status === 'arrived' ||
                    order.delivery_status === 'evidence_received' ||
                    order.order_status === 'arrived'
                      ? 'Courier Has Arrived — Inspect Hardware Before Handover'
                      : order.delivery_status === 'in_transit' ||
                        order.order_status === 'in_transit'
                      ? 'Order In Transit — Inspect Hardware Upon Arrival'
                      : 'Order Dispatched — Inspect Hardware Before Handover'}
                  </span>
                </p>
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                  {isBuyer
                    ? 'Inspect the physical condition and specifications upon arrival. Share your private 6-digit Handover OTP with the courier only after you are satisfied with the hardware.'
                    : 'Delivery is in progress. Only the buyer has access to the private 6-digit Handover OTP for delivery verification.'}
                </p>

                {/* SECURITY FIX: ONLY the buyer (never the seller!) can view delivery_otp */}
                {isBuyer && order.delivery_otp && (
                  <div className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-blue-300 dark:border-blue-800 mt-1">
                    <span className="text-[10px] font-bold uppercase text-slate-400">
                      Private Handover OTP:
                    </span>
                    <span className="font-mono font-black text-base tracking-widest text-blue-600 dark:text-blue-400">
                      {order.delivery_otp}
                    </span>
                  </div>
                )}
              </div>

              {isBuyer && (
                <form action={handleBuyerConfirmDelivery} className="shrink-0">
                  <Button
                    type="submit"
                    className="w-full sm:w-auto bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl h-11 px-5 cursor-pointer"
                  >
                    Confirm I Received This Order
                  </Button>
                </form>
              )}
            </div>
          ) : (
            <div className="p-4 sm:p-5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
              <div className="space-y-1">
                <p className="font-black text-sm text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>
                    {isProtectionActive
                      ? `Delivery Verified — ${protectionDaysLeft} Day${
                          protectionDaysLeft === 1 ? '' : 's'
                        } of Buyer Protection Remaining`
                      : 'Delivery Verified — Inspection Window Completed'}
                  </span>
                </p>
                <p className="text-emerald-800 dark:text-emerald-300">
                  {order.delivered_at
                    ? `Verified on ${new Date(order.delivered_at).toLocaleDateString(
                        'en-NG'
                      )}. `
                    : ''}
                  {isProtectionActive && protectionEndsDate
                    ? `Buyer inspection coverage runs until ${protectionEndsDate.toLocaleDateString(
                        'en-NG'
                      )}.`
                    : 'The 72-hour BenchTech inspection window has closed. If your device develops a fault within a stated seller or manufacturer warranty, open a Warranty Support Claim below.'}
                </p>
              </div>

              <div className="flex flex-wrap gap-2 shrink-0">
                {orderDispute ? (
                  <Link href={`/disputes/${orderDispute.id}`}>
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-xs font-bold rounded-xl h-10 border-amber-400 text-amber-800 dark:text-amber-200 cursor-pointer"
                    >
                      View Dispute ({orderDispute.case_number})
                    </Button>
                  </Link>
                ) : isBuyer && isProtectionActive ? (
                  <Link href={`/orders/${order.id}/dispute`}>
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-xs font-bold rounded-xl h-10 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 cursor-pointer"
                    >
                      Report Hardware Issue
                    </Button>
                  </Link>
                ) : isBuyer ? (
                  <Link href={`/help?topic=warranty&order=${encodeURIComponent(orderRef)}`}>
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-xs font-bold rounded-xl h-10 border-blue-300 dark:border-blue-800 text-blue-700 dark:text-blue-300 cursor-pointer"
                    >
                      Open Warranty Claim
                    </Button>
                  </Link>
                ) : null}

                {orderRefund && (
                  <Link href={`/refunds/${orderRefund.id}`}>
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-xs font-bold rounded-xl h-10 cursor-pointer"
                    >
                      Refund Status
                    </Button>
                  </Link>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Verified Purchase Review (Delivered Orders) */}
        {isDelivered && !isCancelled && !isRefunded && (
          <OrderReviewCard
            orderId={order.id}
            sellerName={sellerDisplayName}
            canSubmit={isBuyer && !existingReview}
            initialReview={existingReview}
          />
        )}

        {/* 3. Purchased Products & Specs */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs space-y-5">
          <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
            <h2 className="text-sm font-black uppercase tracking-wider text-slate-900 dark:text-white">
              Purchased Hardware &amp; Specifications ({purchasedItems.length}{' '}
              {purchasedItems.length === 1 ? 'Product' : 'Products'})
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Verify each device against these recorded specifications upon delivery
            </p>
          </div>

          <div className="space-y-5">
            {purchasedItems.map((item, idx) => {
              const unitPrice = Number(item.price || 0)
              const qty = Number(item.quantity || 1)
              const lineTotal = unitPrice * qty

              const safeSpecs = stripSensitiveSpecs(
                item.specs as Record<string, unknown> | undefined
              )
              const specEntries = Object.entries(safeSpecs).filter(
                ([, v]) => v && typeof v === 'string'
              )

              return (
                <div
                  key={`${item.id}-${idx}`}
                  className="p-4 sm:p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800 space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <Link
                        href={`/products/${item.id}`}
                        className="w-20 h-20 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-2 flex items-center justify-center shrink-0 overflow-hidden"
                      >
                        {item.image ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={item.image}
                            alt={item.title}
                            className="w-full h-full object-contain"
                          />
                        ) : (
                          <Package className="w-7 h-7 text-slate-400" />
                        )}
                      </Link>

                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            href={`/products/${item.id}`}
                            className="text-sm sm:text-base font-black text-slate-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400"
                          >
                            {item.title}
                          </Link>
                          <Badge
                            variant="outline"
                            className="text-[10px] font-bold capitalize"
                          >
                            {item.condition?.replace(/_/g, ' ') || 'Verified'}
                          </Badge>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <span className="flex items-center gap-1 font-semibold text-slate-700 dark:text-slate-300">
                            <Store className="w-3.5 h-3.5 text-blue-600" />
                            Sold by:{' '}
                            <Link
                              href={`/sellers/${item.seller_id}`}
                              className="hover:underline text-blue-600 dark:text-blue-400"
                            >
                              {item.seller_name}
                            </Link>
                          </span>
                          <span>•</span>
                          <span className="flex items-center gap-1">
                            <MapPin className="w-3 h-3" />
                            {item.seller_district}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="sm:text-right shrink-0 border-t sm:border-t-0 border-slate-200/70 dark:border-slate-700 pt-3 sm:pt-0">
                      <span className="text-xs text-slate-400 block">
                        Qty: <strong className="text-slate-900 dark:text-white">{qty}</strong> × ₦
                        {unitPrice.toLocaleString()}
                      </span>
                      <span className="text-base font-black text-blue-600 dark:text-blue-400">
                        ₦{lineTotal.toLocaleString()}
                      </span>
                    </div>
                  </div>

                  {specEntries.length > 0 ? (
                    <div className="pt-3 border-t border-slate-200/70 dark:border-slate-700/70 space-y-2">
                      <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                        <Cpu className="w-3.5 h-3.5 text-blue-600" />
                        Recorded Hardware Specifications
                      </span>

                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 text-xs">
                        {specEntries.map(([key, value]) => (
                          <div
                            key={key}
                            className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800"
                          >
                            <span className="text-[10px] font-bold uppercase text-slate-400 block truncate">
                              {formatSpecLabel(key)}
                            </span>
                            <span className="font-bold text-slate-900 dark:text-white block truncate mt-0.5">
                              {String(value)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="pt-3 border-t border-slate-200/70 dark:border-slate-700/70 flex flex-wrap items-center gap-4 text-xs text-slate-500">
                      {item.brand && (
                        <span>
                          Brand: <strong className="text-slate-900 dark:text-white">{item.brand}</strong>
                        </span>
                      )}
                      {item.model && (
                        <span>
                          Model: <strong className="text-slate-900 dark:text-white">{item.model}</strong>
                        </span>
                      )}
                      <span>
                        Condition:{' '}
                        <strong className="capitalize text-slate-900 dark:text-white">
                          {item.condition?.replace(/_/g, ' ') || 'Verified'}
                        </strong>
                      </span>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>

        {/* 4. Delivery & Escrow Summary */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="space-y-1">
            <span className="text-[10px] font-bold uppercase text-slate-400 block">
              Delivery Destination &amp; Method
            </span>
            <p className="font-bold text-slate-900 dark:text-white capitalize">
              Method: {order.delivery_method || 'Abuja Dispatch'}
            </p>
            <p className="text-slate-500 dark:text-slate-400">
              Location: {order.delivery_address || order.delivery_area || 'Abuja'}
            </p>
          </div>

          <div className="space-y-1 sm:text-right">
            <span className="text-[10px] font-bold uppercase text-slate-400 block">
              Payment Protection Status
            </span>
            <p className="font-bold text-emerald-600 dark:text-emerald-400 flex sm:justify-end items-center gap-1">
              <Lock className="w-3.5 h-3.5" />
              <span>
                {order.payout_status === 'paid'
                  ? 'Settled to Seller'
                  : order.payout_status === 'eligible'
                  ? 'Eligible for Seller Payout'
                  : 'Protected in Inspection Hold'}
              </span>
            </p>
            <p className="text-slate-500 dark:text-slate-400">
              Seller product payout is released only after verified delivery and inspection.
            </p>
          </div>
        </div>
      </main>
    </div>
  )
}
