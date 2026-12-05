import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getAdminDb } from '@/lib/supabase/admin'
import { resolveOrderItemsForOrder } from '@/lib/orders/resolveOrderItems'
import {
  adminVerifyOrderDelivery,
  adminReleaseOrderPayout,
  adminRefundOrder,
  adminPartialRefundOrder,
} from '@/app/admin/actions'
import { adminMarkDeliveryEarningPaidAction } from '@/app/actions/delivery'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  ArrowLeft,
  User,
  Store,
  CreditCard,
  Truck,
  ShieldCheck,
  AlertTriangle,
  Wallet,
  RotateCcw,
  Clock,
  CheckCircle2,
  Camera,
  FileText,
} from 'lucide-react'

export const dynamic = 'force-dynamic'

export default async function AdminOrderEvidenceChainPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const adminDb = getAdminDb()

  const [
    { data: order },
    { data: deliveryRow },
    { data: disputes },
    { data: refunds },
    { data: ledgerRows },
    { data: auditEvents },
  ] = await Promise.all([
    adminDb
      .from('orders')
      .select(
        `
        *,
        product:products(id, title, price, images, condition, category),
        buyer:profiles!orders_buyer_id_fkey(id, full_name, email, phone, district, street_address),
        seller:profiles!orders_seller_id_fkey(id, business_name, full_name, email, phone, district, street_address)
      `
      )
      .eq('id', id)
      .maybeSingle(),
    adminDb.from('deliveries').select('*').eq('order_id', id).maybeSingle(),
    adminDb
      .from('disputes')
      .select('*, evidence:dispute_evidence(*)')
      .eq('order_id', id)
      .order('created_at', { ascending: false }),
    adminDb
      .from('refunds')
      .select('*')
      .eq('order_id', id)
      .order('created_at', { ascending: false }),
    adminDb
      .from('financial_ledger')
      .select('*')
      .eq('order_id', id)
      .order('created_at', { ascending: false }),
    adminDb
      .from('audit_events')
      .select('*')
      .eq('target_id', id)
      .order('created_at', { ascending: false })
      .limit(50),
  ])

  if (!order) notFound()

  const events = auditEvents || []
  const preDispatchEv = events.find((e) => e.action === 'READY_FOR_PICKUP')
  const pickupEv = events.find((e) => e.action === 'PICKUP_EVIDENCE_SUBMITTED')
  const deliveryProofEv = events.find(
    (e) =>
      e.action === 'DELIVERY_PROOF_SUBMITTED' ||
      e.action === 'courier_verified_delivery_handover'
  )
  const exceptionEv = events.find(
    (e) => e.action === 'courier_reported_delivery_exception'
  )
  const partnerEarningEv = events.find(
    (e) => e.action === 'delivery_partner_earning_payable'
  )

  const preMeta = (preDispatchEv?.metadata || {}) as Record<string, unknown>
  const preEvidence = (preMeta.pre_dispatch_evidence || {}) as Record<
    string,
    unknown
  >
  const pickupMeta = (pickupEv?.metadata || {}) as Record<string, unknown>
  const proofMeta = (deliveryProofEv?.metadata || {}) as Record<string, unknown>
  const exMeta = (exceptionEv?.metadata || {}) as Record<string, unknown>
  const earnMeta = (partnerEarningEv?.metadata || {}) as Record<string, unknown>

  const deliveryRef = `DL-${String(order.id).replace(/-/g, '').slice(0, 6).toUpperCase()}`
  const isDelivered = order.delivery_status === 'verified'
  const isPaidOut = order.payout_status === 'paid'
  const isRefunded = order.order_status === 'refunded'
  const partnerEarningPaid = partnerEarningEv?.result === 'paid'
  const grossAmount = Number(order.total_amount || order.amount || 0)

  const checkoutEv = events.find((e) => e.action === 'order_checkout_completed')
  const auditItems = Array.isArray(checkoutEv?.metadata?.items)
    ? checkoutEv.metadata.items
    : undefined
  const primaryPrice = Number(order.product?.price || 0)
  let catalogProducts: Array<Record<string, unknown>> = []
  if ((auditItems && auditItems.length > 0) || (grossAmount > primaryPrice && primaryPrice > 0)) {
    const { data: candidateProds } = await adminDb
      .from('products')
      .select('id, title, price, condition, brand, model, category, images, specs, seller_id')
      .order('created_at', { ascending: false })
      .limit(250)
    catalogProducts = (candidateProds || []) as Array<Record<string, unknown>>
  }
  const purchasedItems = resolveOrderItemsForOrder({
    order,
    auditItems,
    allCatalogProducts: catalogProducts,
  })

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <Link
            href="/admin/orders"
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
                Order Evidence Chain
              </h1>
              <Badge className="font-mono text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200">
                {order.order_number || `SB-${order.id.slice(0, 8)}`}
              </Badge>
              <Badge className="font-mono text-[10px] bg-sky-50 dark:bg-sky-950 text-sky-700 dark:text-sky-300">
                {deliveryRef}
              </Badge>
              {order.payment_reference && (
                <Badge className="font-mono text-[10px] bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300">
                  PAY: {order.payment_reference}
                </Badge>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Unified operational &amp; financial audit trail linking Buyer, Seller, Payment, Delivery, Protection, Dispute, Partner Earning, and Seller Payout.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Badge className="text-[10px] font-bold capitalize bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
            Order: {order.order_status || order.status || 'paid'}
          </Badge>
          <Badge className="text-[10px] font-bold capitalize bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300">
            Delivery: {order.delivery_status?.replace(/_/g, ' ') || 'pending'}
          </Badge>
          <Badge className="text-[10px] font-bold capitalize bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
            Seller Payout: {order.payout_status?.replace(/_/g, ' ') || 'on hold'}
          </Badge>
        </div>
      </div>

      {/* Chain Overview Grid: Buyer | Seller | Payment & Protection */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 space-y-2">
          <span className="text-[10px] font-black uppercase text-emerald-600 flex items-center gap-1.5">
            <User className="w-3.5 h-3.5" /> Buyer
          </span>
          <p className="font-black text-sm text-slate-900 dark:text-white">
            {order.buyer?.full_name || 'Buyer'}
          </p>
          <p className="text-slate-500">{order.buyer?.phone || 'No phone'}</p>
          <p className="text-slate-500">
            Dropoff: {order.delivery_address || order.delivery_area || order.buyer?.district || 'Abuja'}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 space-y-2">
          <span className="text-[10px] font-black uppercase text-blue-600 flex items-center gap-1.5">
            <Store className="w-3.5 h-3.5" /> Seller &amp; Product
          </span>
          <p className="font-black text-sm text-slate-900 dark:text-white">
            {order.seller?.business_name || order.seller?.full_name || 'Seller'}
          </p>
          <div className="space-y-1">
            {purchasedItems.length > 0 ? (
              purchasedItems.map((item, idx) => (
                <p
                  key={`${item.id}-${idx}`}
                  className="text-slate-700 dark:text-slate-300 font-semibold"
                >
                  {item.title} ×{item.quantity} (₦{Number(item.price || 0).toLocaleString()})
                </p>
              ))
            ) : (
              <p className="text-slate-700 dark:text-slate-300 font-semibold">
                {order.product?.title || 'Hardware Order'}
              </p>
            )}
          </div>
          <p className="text-slate-500">
            Pickup: {deliveryRow?.pickup_address || order.seller?.street_address || order.seller?.district || 'Abuja'}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 space-y-2">
          <span className="text-[10px] font-black uppercase text-purple-600 flex items-center gap-1.5">
            <CreditCard className="w-3.5 h-3.5" /> Payment &amp; Protection
          </span>
          <p className="font-black text-sm text-slate-900 dark:text-white">
            Gross Paid: ₦{grossAmount.toLocaleString()}
          </p>
          <p className="text-slate-600 dark:text-slate-300">
            Commission: ₦{Number(order.marketplace_fee || 0).toLocaleString()} • Net Seller: ₦
            {Number(order.seller_payout || 0).toLocaleString()}
          </p>
          <p className="text-slate-500">
            Protection Ends:{' '}
            {order.protection_ends_at
              ? new Date(order.protection_ends_at).toLocaleString('en-NG')
              : 'Starts after verified delivery'}
          </p>
        </div>
      </div>

      {/* 3-Sided Operational Evidence Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
        {/* Seller Pre-Dispatch */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 space-y-3">
          <h2 className="font-black text-sm flex items-center gap-2 text-blue-600 dark:text-blue-400">
            <ShieldCheck className="w-4 h-4" /> 1. Seller Pre-Dispatch Evidence
          </h2>
          <div className="space-y-1 text-slate-600 dark:text-slate-300">
            <p>
              <strong>Serial / IMEI:</strong>{' '}
              <span className="font-mono">{String(preEvidence.serial_imei || 'Not provided')}</span>
            </p>
            <p>
              <strong>Condition Check:</strong>{' '}
              {String(preEvidence.condition_summary || 'Not logged')}
            </p>
            <p>
              <strong>Notes:</strong> {String(preMeta.seller_notes || 'None')}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {[
              ...(Array.isArray(preEvidence.product_photos)
                ? preEvidence.product_photos.map(String)
                : []),
              ...(preEvidence.packaging_photo_url
                ? [String(preEvidence.packaging_photo_url)]
                : []),
            ].map((url, idx) => (
              <a
                key={url}
                href={url}
                target="_blank"
                rel="noreferrer"
                className="w-16 h-16 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={url}
                  alt={`Pre-dispatch ${idx + 1}`}
                  className="w-full h-full object-cover"
                />
              </a>
            ))}
          </div>
        </div>

        {/* Courier Pickup & Handover Evidence */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 space-y-3">
          <h2 className="font-black text-sm flex items-center gap-2 text-sky-600 dark:text-sky-400">
            <Truck className="w-4 h-4" /> 2. Courier Pickup &amp; Delivery Proof
          </h2>
          <div className="space-y-1 text-slate-600 dark:text-slate-300">
            <p>
              <strong>Courier:</strong> {order.courier_name || 'Unassigned'}{' '}
              {order.courier_phone ? `(${order.courier_phone})` : ''}
            </p>
            <p>
              <strong>Pickup Note:</strong>{' '}
              {String(pickupMeta.package_seal_note || 'No pickup evidence logged')}
            </p>
            <p>
              <strong>Delivery Proof:</strong>{' '}
              {deliveryProofEv
                ? `${String(proofMeta.proof_method || 'OTP').replace(/_/g, ' ')} • ${
                    proofMeta.recipient_signature
                      ? `Recipient: ${String(proofMeta.recipient_signature)}`
                      : 'OTP Verified'
                  }`
                : 'Not verified yet'}
            </p>
            {order.delivery_exception && (
              <p className="text-amber-600 dark:text-amber-400 font-bold">
                Exception: {order.delivery_exception}
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {[
              pickupMeta.package_photo_url,
              proofMeta.delivery_photo_url,
              exMeta.evidence_photo_url,
            ]
              .filter(Boolean)
              .map((url, idx) => (
                <a
                  key={String(url)}
                  href={String(url)}
                  target="_blank"
                  rel="noreferrer"
                  className="w-16 h-16 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={String(url)}
                    alt={`Courier evidence ${idx + 1}`}
                    className="w-full h-full object-cover"
                  />
                </a>
              ))}
          </div>
        </div>

        {/* Disputes & Refunds */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 space-y-3">
          <h2 className="font-black text-sm flex items-center gap-2 text-rose-600 dark:text-rose-400">
            <AlertTriangle className="w-4 h-4" /> 3. Disputes &amp; Refunds
          </h2>
          {disputes && disputes.length > 0 ? (
            disputes.map(
              (d: {
                id: string
                case_number?: string
                status: string
                reason: string
                description: string
                evidence?: Array<{ id: string; file_url: string }>
              }) => (
                <div
                  key={d.id}
                  className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <Link
                      href={`/disputes/${d.id}`}
                      className="font-bold text-blue-600 hover:underline"
                    >
                      Case #{d.case_number || d.id.slice(0, 8)}
                    </Link>
                    <Badge className="text-[10px] capitalize">{d.status}</Badge>
                  </div>
                  <p className="font-semibold capitalize">
                    {String(d.reason || '').replace(/_/g, ' ')}
                  </p>
                  <p className="text-slate-500 line-clamp-3">{d.description}</p>
                  {d.evidence && d.evidence.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {d.evidence.map((ev) => (
                        <a
                          key={ev.id}
                          href={ev.file_url}
                          target="_blank"
                          rel="noreferrer"
                          className="w-12 h-12 rounded-lg overflow-hidden border border-slate-200"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={ev.file_url}
                            alt="Dispute evidence"
                            className="w-full h-full object-cover"
                          />
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              )
            )
          ) : (
            <p className="text-slate-400">No disputes filed on this order.</p>
          )}

          {refunds && refunds.length > 0 && (
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1">
              <span className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                <Camera className="w-3 h-3" /> Refund Records
              </span>
              {refunds.map(
                (r: {
                  id: string
                  amount: number
                  status: string
                  reason?: string
                }) => (
                  <p key={r.id} className="text-slate-500">
                    ₦{Number(r.amount || 0).toLocaleString()} •{' '}
                    <strong className="capitalize">{r.status}</strong>{' '}
                    {r.reason ? `(${r.reason})` : ''}
                  </p>
                )
              )}
            </div>
          )}
        </div>
      </div>

      {/* Decoupled Financial Controls: Delivery Partner Earning vs Seller Product Payout */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
        {/* Delivery Partner Earning (Separate from Seller Escrow) */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-black text-sm flex items-center gap-2">
              <Truck className="w-4 h-4 text-sky-600" /> Delivery Partner Earning (Decoupled)
            </h2>
            {partnerEarningEv && (
              <Badge
                className={`text-[10px] font-bold uppercase ${
                  partnerEarningPaid
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-blue-50 text-blue-700'
                }`}
              >
                {partnerEarningPaid ? 'Paid' : 'Payable'}
              </Badge>
            )}
          </div>
          {partnerEarningEv ? (
            <div className="space-y-3">
              <p className="text-slate-600 dark:text-slate-300">
                Courier: <strong>{String(earnMeta.courier_name || order.courier_name || 'Partner')}</strong> •
                Amount:{' '}
                <strong className="text-slate-900 dark:text-white">
                  ₦{Number(earnMeta.earning_amount || 0).toLocaleString()}
                </strong>{' '}
                ({String(earnMeta.split_percent || 70)}% of ₦
                {Number(earnMeta.delivery_fee_total || 0).toLocaleString()} delivery fee)
              </p>
              <p className="text-[11px] text-slate-500">
                Per platform rules, completed delivery earnings are settled separately from buyer-protection holds and seller disputes.
              </p>
              {!partnerEarningPaid && (
                <form
                  action={async () => {
                    'use server'
                    await adminMarkDeliveryEarningPaidAction(order.id)
                  }}
                >
                  <Button
                    type="submit"
                    size="sm"
                    className="bg-sky-600 hover:bg-sky-700 text-white rounded-xl h-9 text-xs font-bold gap-1.5 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Mark Delivery Partner Earning Paid</span>
                  </Button>
                </form>
              )}
            </div>
          ) : (
            <p className="text-slate-400">
              No delivery partner earning generated yet (generated automatically upon verified courier handover).
            </p>
          )}
        </div>

        {/* Seller Product Payout & Refund Controls */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 space-y-3">
          <h2 className="font-black text-sm flex items-center gap-2">
            <Wallet className="w-4 h-4 text-emerald-600" /> Seller Escrow &amp; Refund Controls
          </h2>
          {!isPaidOut && !isRefunded ? (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                {!isDelivered && (
                  <form
                    action={async () => {
                      'use server'
                      await adminVerifyOrderDelivery(order.id)
                    }}
                  >
                    <Button
                      type="submit"
                      size="sm"
                      variant="outline"
                      className="rounded-xl h-9 text-xs font-bold border-blue-300 text-blue-600 cursor-pointer"
                    >
                      Admin Verify Delivery
                    </Button>
                  </form>
                )}

                <form
                  action={async () => {
                    'use server'
                    await adminReleaseOrderPayout(order.id)
                  }}
                >
                  <Button
                    type="submit"
                    size="sm"
                    className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl h-9 text-xs font-bold gap-1.5 cursor-pointer"
                  >
                    <Wallet className="w-3.5 h-3.5" />
                    <span>Release Seller Payout</span>
                  </Button>
                </form>

                <form
                  action={async () => {
                    'use server'
                    await adminRefundOrder(order.id)
                  }}
                >
                  <Button
                    type="submit"
                    size="sm"
                    variant="outline"
                    className="border-red-300 text-red-600 rounded-xl h-9 text-xs font-bold gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Full Refund Buyer</span>
                  </Button>
                </form>
              </div>

              {/* Partial Refund Form (Spec §21) */}
              <form
                action={adminPartialRefundOrder}
                className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800"
              >
                <input type="hidden" name="orderId" value={order.id} />
                <input
                  type="number"
                  name="refundAmount"
                  min={100}
                  max={Math.max(100, grossAmount - 100)}
                  required
                  placeholder="Partial refund ₦ amount"
                  className="h-9 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs w-44"
                />
                <input
                  type="text"
                  name="reason"
                  placeholder="Arbitration reason..."
                  className="h-9 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs flex-1 min-w-[140px]"
                />
                <Button
                  type="submit"
                  size="sm"
                  variant="outline"
                  className="rounded-xl h-9 text-xs font-bold border-amber-300 text-amber-700 dark:text-amber-300 cursor-pointer"
                >
                  Issue Partial Refund
                </Button>
              </form>
            </div>
          ) : (
            <p className="text-slate-500">
              Seller payout is already finalized ({order.payout_status} / {order.order_status}).
            </p>
          )}
        </div>
      </div>

      {/* Auditable Event Timeline & Financial Ledger */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 space-y-3">
          <h2 className="font-black text-sm flex items-center gap-2">
            <Clock className="w-4 h-4 text-blue-600" /> Auditable Event Timeline ({events.length})
          </h2>
          {events.length > 0 ? (
            <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
              {events.map((ev) => (
                <div
                  key={ev.id}
                  className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-[11px] text-slate-900 dark:text-white">
                      {ev.action}
                    </span>
                    <Badge className="text-[10px]">{ev.result}</Badge>
                  </div>
                  <p className="text-[10px] text-slate-400">
                    {new Date(ev.created_at).toLocaleString('en-NG')}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-slate-400">No audit events recorded yet.</p>
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 space-y-3">
          <h2 className="font-black text-sm flex items-center gap-2">
            <FileText className="w-4 h-4 text-emerald-600" /> Financial Ledger Entries (
            {ledgerRows?.length || 0})
          </h2>
          {ledgerRows && ledgerRows.length > 0 ? (
            <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
              {ledgerRows.map(
                (row: {
                  id: string
                  transaction_type: string
                  amount: number
                  status?: string
                  reference?: string
                  created_at: string
                }) => (
                  <div
                    key={row.id}
                    className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2"
                  >
                    <div>
                      <p className="font-bold capitalize text-slate-900 dark:text-white">
                        {String(row.transaction_type || '').replace(/_/g, ' ')}
                      </p>
                      <p className="text-[10px] text-slate-400 font-mono">
                        {row.reference || row.id.slice(0, 8)} •{' '}
                        {new Date(row.created_at).toLocaleString('en-NG')}
                      </p>
                    </div>
                    <span className="font-black text-slate-900 dark:text-white">
                      ₦{Number(row.amount || 0).toLocaleString()}
                    </span>
                  </div>
                )
              )}
            </div>
          ) : (
            <p className="text-slate-400">No financial ledger entries recorded yet.</p>
          )}
        </div>
      </div>
    </div>
  )
}
