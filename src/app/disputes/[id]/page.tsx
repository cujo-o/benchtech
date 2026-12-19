import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getAdminDb, isAdminProfile } from '@/lib/supabase/admin'
import { Navbar } from '@/components/Navbar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DisputeAppealPanel } from './DisputeAppealPanel'
import {
  ShieldAlert,
  Clock,
  ArrowLeft,
  Package,
  MessageSquare,
  Send,
  CheckCircle2,
  Camera,
  FileSearch,
} from 'lucide-react'

export const dynamic = 'force-dynamic'

export default async function DisputeDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect(`/login?next=/disputes/${id}`)

  const adminDb = getAdminDb()

  const [{ data: viewerProfile }, { data: dispute }] = await Promise.all([
    adminDb
      .from('profiles')
      .select('role, roles, is_admin')
      .eq('id', user.id)
      .maybeSingle(),
    adminDb
      .from('disputes')
      .select(
        `
        *,
        order:orders(
          *,
          product:products(id, title, price, images, condition),
          seller:profiles!orders_seller_id_fkey(business_name, full_name, phone, district)
        ),
        buyer:profiles!disputes_buyer_id_fkey(full_name, business_name, phone),
        seller:profiles!disputes_seller_id_fkey(business_name, full_name, phone),
        messages:dispute_messages(*, sender:profiles(full_name, business_name)),
        evidence:dispute_evidence(*)
      `
      )
      .eq('id', id)
      .maybeSingle(),
  ])

  if (!dispute) notFound()

  const isAdmin = isAdminProfile(viewerProfile)
  if (
    dispute.buyer_id !== user.id &&
    dispute.seller_id !== user.id &&
    !isAdmin
  ) {
    redirect('/orders')
  }

  // Fetch real 3-way operational evidence audit events + any existing appeal by this user
  const [{ data: orderAudits }, { data: existingAppeal }] = await Promise.all([
    adminDb
      .from('audit_events')
      .select('id, action, result, metadata, created_at')
      .eq('target_id', dispute.order_id)
      .in('action', [
        'READY_FOR_PICKUP',
        'PICKUP_EVIDENCE_SUBMITTED',
        'DELIVERY_PROOF_SUBMITTED',
        'courier_verified_delivery_handover',
        'courier_reported_delivery_exception',
        'delivery_partner_earning_payable',
      ])
      .order('created_at', { ascending: false })
      .limit(30),
    adminDb
      .from('audit_events')
      .select('id')
      .eq('action', 'dispute_appeal_requested')
      .eq('target_id', dispute.id)
      .eq('actor_id', user.id)
      .maybeSingle(),
  ])

  const audits = orderAudits || []
  const preDispatchEv = audits.find((a) => a.action === 'READY_FOR_PICKUP')
  const pickupEv = audits.find((a) => a.action === 'PICKUP_EVIDENCE_SUBMITTED')
  const deliveryProofEv = audits.find(
    (a) =>
      a.action === 'DELIVERY_PROOF_SUBMITTED' ||
      a.action === 'courier_verified_delivery_handover'
  )
  const exceptionEv = audits.find(
    (a) => a.action === 'courier_reported_delivery_exception'
  )
  const earningEv = audits.find(
    (a) => a.action === 'delivery_partner_earning_payable'
  )

  const preDispatchMeta = (preDispatchEv?.metadata || {}) as Record<
    string,
    unknown
  >
  const preEvidence = (preDispatchMeta.pre_dispatch_evidence || {}) as Record<
    string,
    unknown
  >
  const preDispatchPhotos: string[] = [
    ...(Array.isArray(preEvidence.product_photos)
      ? preEvidence.product_photos.map(String)
      : []),
    ...(preEvidence.packaging_photo_url
      ? [String(preEvidence.packaging_photo_url)]
      : []),
  ]

  const pickupMeta = (pickupEv?.metadata || {}) as Record<string, unknown>
  const deliveryProofMeta = (deliveryProofEv?.metadata || {}) as Record<
    string,
    unknown
  >
  const exceptionMeta = (exceptionEv?.metadata || {}) as Record<string, unknown>

  const order = dispute.order
  const product = order?.product
  const isClosed = dispute.status === 'resolved' || dispute.status === 'closed'

  const statusIndexMap: Record<string, number> = {
    open: 1,
    opened: 1,
    awaiting_buyer_evidence: 1,
    awaiting_seller_response: 2,
    under_review: 3,
    resolved: 4,
    closed: 4,
  }
  const activeStep = statusIndexMap[dispute.status] || 1

  const steps = [
    { num: 1, label: 'Opened' },
    { num: 2, label: 'Buyer Evidence' },
    { num: 3, label: 'Seller Response' },
    { num: 4, label: 'Under Review' },
    { num: 5, label: 'Resolved' },
  ]

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <Navbar />

      <main className="max-w-5xl mx-auto px-3 sm:px-6 py-6 sm:py-8 space-y-6">
        {/* Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xs">
          <div className="flex items-center gap-3">
            <Link
              href={`/orders/${dispute.order_id}`}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 transition"
            >
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base sm:text-lg font-black">
                  Dispute Case #{dispute.case_number || dispute.id.slice(0, 8)}
                </h1>
                <Badge
                  className={`border text-[10px] font-bold capitalize ${
                    isClosed
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                      : 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                  }`}
                >
                  {dispute.status.replace(/_/g, ' ')}
                </Badge>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Opened on{' '}
                {new Date(dispute.created_at).toLocaleDateString('en-NG', {
                  dateStyle: 'medium',
                })}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between sm:block sm:text-right">
            <span className="text-[10px] font-bold text-slate-400 uppercase block">
              Disputed Hold
            </span>
            <span className="text-lg font-black text-red-600 dark:text-red-400">
              ₦{Number(order?.total_amount || order?.amount || 0).toLocaleString()}
            </span>
          </div>
        </div>

        {/* Mobile-Safe Horizontal Stepper */}
        <div className="bg-white dark:bg-slate-900 p-4 sm:p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xs space-y-4">
          <div className="overflow-x-auto pb-1">
            <div className="grid grid-cols-5 gap-2 min-w-[460px] text-center text-xs font-bold">
              {steps.map((s) => {
                const done = activeStep >= s.num || (s.num === 1 && activeStep >= 1)
                const isFinalDone = s.num === 5 && activeStep >= 4
                return (
                  <div
                    key={s.num}
                    className={`space-y-1 ${
                      isFinalDone
                        ? 'text-emerald-600'
                        : done
                        ? 'text-blue-600 dark:text-blue-400'
                        : 'text-slate-400'
                    }`}
                  >
                    <div
                      className={`w-7 h-7 mx-auto rounded-full flex items-center justify-center text-xs ${
                        isFinalDone
                          ? 'bg-emerald-600 text-white'
                          : done
                          ? 'bg-blue-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800'
                      }`}
                    >
                      {done || isFinalDone ? '✓' : s.num}
                    </div>
                    <span className="block text-[11px]">{s.label}</span>
                  </div>
                )
              })}
            </div>
          </div>

          {dispute.seller_response_deadline && !isClosed && (
            <div className="p-3.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-2xl flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200">
              <span className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  <strong>Respond by:</strong>{' '}
                  {new Date(dispute.seller_response_deadline).toLocaleString(
                    'en-NG'
                  )}
                </span>
              </span>
              <span className="text-[11px] font-bold">48-Hour Arbitration Window</span>
            </div>
          )}

          {isClosed && (
            <div className="p-3.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 rounded-2xl flex items-center gap-2 text-xs text-emerald-800 dark:text-emerald-200 font-semibold">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                Case Resolved:{' '}
                <strong className="capitalize">
                  {(dispute.resolution || 'Completed').replace(/_/g, ' ')}
                </strong>
                {dispute.resolved_at
                  ? ` on ${new Date(dispute.resolved_at).toLocaleDateString('en-NG')}`
                  : ''}
              </span>
            </div>
          )}
        </div>

        {/* 3-Way Operational Evidence Chain (Spec §19 & §20) */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-purple-600" />
              <div>
                <h2 className="font-black text-sm text-slate-900 dark:text-slate-100">
                  3-Way Operational Evidence Chain
                </h2>
                <p className="text-[11px] text-slate-400">
                  Real recorded logs from Seller pre-dispatch, Delivery partner pickup/handover, and Buyer claim
                </p>
              </div>
            </div>
            {isAdmin && (
              <Link
                href={`/admin/orders/${dispute.order_id}`}
                className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline"
              >
                <FileSearch className="w-3.5 h-3.5" />
                <span>Open Full Admin Audit Chain</span>
              </Link>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            {/* 1. Seller Pre-Dispatch Evidence */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2">
              <span className="text-[10px] font-black uppercase text-blue-600 dark:text-blue-400 tracking-wider block">
                1. Seller Pre-Dispatch
              </span>
              <p className="font-bold text-slate-800 dark:text-slate-200">
                {order?.seller?.business_name ||
                  dispute.seller?.business_name ||
                  'Vendor'}
              </p>
              <div className="space-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                <p>
                  Dispatch Status:{' '}
                  <span className="font-semibold text-slate-800 dark:text-slate-200 capitalize">
                    {order?.delivery_status?.replace(/_/g, ' ') || 'Pending'}
                  </span>
                </p>
                <p>
                  Serial / IMEI:{' '}
                  <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                    {String(preEvidence.serial_imei || 'Not submitted')}
                  </span>
                </p>
                <p>
                  Condition Log:{' '}
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {String(
                      preEvidence.condition_summary ||
                        'No pre-dispatch checklist recorded'
                    )}
                  </span>
                </p>
              </div>
              {preDispatchPhotos.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {preDispatchPhotos.map((url, idx) => (
                    <a
                      key={url}
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                      className="w-12 h-12 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={url}
                        alt={`Seller pre-dispatch ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                    </a>
                  ))}
                </div>
              )}
            </div>

            {/* 2. Delivery Partner Chain */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2">
              <span className="text-[10px] font-black uppercase text-emerald-600 dark:text-emerald-400 tracking-wider block">
                2. Delivery Logistics Record
              </span>
              <p className="font-bold text-slate-800 dark:text-slate-200">
                {order?.courier_name ||
                  String(deliveryProofMeta.courier_name || '') ||
                  'Unassigned / Store Pickup'}
              </p>
              <div className="space-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                <p>
                  Pickup Evidence:{' '}
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {pickupEv
                      ? String(pickupMeta.package_seal_note || 'Logged')
                      : 'Not recorded'}
                  </span>
                </p>
                <p>
                  Delivery Proof:{' '}
                  <span className="font-semibold text-slate-800 dark:text-slate-200 capitalize">
                    {deliveryProofEv
                      ? String(
                          deliveryProofMeta.proof_method ||
                            'OTP Handover Verified'
                        ).replace(/_/g, ' ')
                      : order?.delivery_status?.replace(/_/g, ' ') || 'Pending verification'}
                  </span>
                </p>
                <p>
                  Exception:{' '}
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {order?.delivery_exception ||
                      String(exceptionMeta.reason || '') ||
                      'None reported'}
                  </span>
                </p>
                <p>
                  Partner Earning:{' '}
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                    {earningEv
                      ? `${earningEv.result === 'paid' ? 'Paid' : 'Payable'} (Separate from dispute)`
                      : 'Not generated'}
                  </span>
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {[
                  pickupMeta.package_photo_url,
                  deliveryProofMeta.delivery_photo_url,
                  exceptionMeta.evidence_photo_url,
                ]
                  .filter(Boolean)
                  .map((url, i) => (
                    <a
                      key={String(url)}
                      href={String(url)}
                      target="_blank"
                      rel="noreferrer"
                      className="w-12 h-12 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={String(url)}
                        alt={`Delivery evidence ${i + 1}`}
                        className="w-full h-full object-cover"
                      />
                    </a>
                  ))}
              </div>
            </div>

            {/* 3. Buyer Claim */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2">
              <span className="text-[10px] font-black uppercase text-rose-600 dark:text-rose-400 tracking-wider block">
                3. Buyer Stated Issue
              </span>
              <p className="font-bold text-slate-800 dark:text-slate-200 capitalize">
                {String(dispute.reason || '').replace(/_/g, ' ')}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed line-clamp-4">
                {dispute.description}
              </p>
              <p className="text-[11px] text-slate-500 flex items-center gap-1 pt-1">
                <Camera className="w-3 h-3" />
                <span>
                  {Array.isArray(dispute.evidence) ? dispute.evidence.length : 0}{' '}
                  buyer photo(s) attached
                </span>
              </p>
            </div>
          </div>
        </div>

        {/* Two-Column Grid: Case Chat & Order Summary */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Mediated Message Thread (8 cols) */}
          <div className="lg:col-span-8 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-2xs space-y-5">
            <h3 className="font-black text-sm flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-blue-600" /> Case Evidence
              &amp; Statements
            </h3>

            {/* Initial Buyer Narrative */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-blue-600 dark:text-blue-400 capitalize">
                  Buyer Complaint ({String(dispute.reason || '').replace(/_/g, ' ')})
                </span>
                <span className="text-[10px] text-slate-400">
                  {new Date(dispute.created_at).toLocaleTimeString('en-NG')}
                </span>
              </div>
              <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300 whitespace-pre-line">
                {dispute.description}
              </p>
            </div>

            {/* Buyer Evidence Thumbnails */}
            {Array.isArray(dispute.evidence) && dispute.evidence.length > 0 && (
              <div className="space-y-2">
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                  Attached Buyer Evidence
                </span>
                <div className="flex flex-wrap gap-2">
                  {dispute.evidence.map(
                    (ev: { id: string; file_url: string }) => (
                      <a
                        key={ev.id}
                        href={ev.file_url}
                        target="_blank"
                        rel="noreferrer"
                        className="w-20 h-20 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 flex items-center justify-center hover:opacity-80 transition"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={ev.file_url}
                          alt="Buyer evidence"
                          className="w-full h-full object-cover"
                        />
                      </a>
                    )
                  )}
                </div>
              </div>
            )}

            {/* Thread Messages */}
            <div className="space-y-3 pt-2">
              {Array.isArray(dispute.messages) && dispute.messages.length > 0 ? (
                dispute.messages.map(
                  (msg: {
                    id: string
                    message: string
                    created_at: string
                    sender?: {
                      business_name?: string | null
                      full_name?: string | null
                    } | null
                  }) => (
                    <div
                      key={msg.id}
                      className="p-3.5 rounded-2xl bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700 text-xs space-y-1"
                    >
                      <div className="flex justify-between font-bold text-slate-500">
                        <span>
                          {msg.sender?.business_name ||
                            msg.sender?.full_name ||
                            'Participant'}
                        </span>
                        <span className="text-[10px] font-normal">
                          {new Date(msg.created_at).toLocaleString('en-NG')}
                        </span>
                      </div>
                      <p className="text-slate-800 dark:text-slate-200 whitespace-pre-line">
                        {msg.message}
                      </p>
                    </div>
                  )
                )
              ) : (
                <p className="text-xs text-slate-400 py-3 text-center">
                  No additional messages logged yet.
                </p>
              )}
            </div>

            {/* Reply Input Form — Hidden Once Closed */}
            {!isClosed ? (
              <div className="space-y-2.5 pt-2">
                {dispute.seller_response_deadline && (
                  <p className="text-[11px] text-amber-700 dark:text-amber-400 flex items-center gap-1.5 font-semibold">
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      Seller response deadline:{' '}
                      {new Date(dispute.seller_response_deadline).toLocaleString('en-NG', {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      })}
                    </span>
                  </p>
                )}
                <form
                  action="/api/disputes/message"
                  method="POST"
                  className="flex gap-2"
                >
                  <input type="hidden" name="disputeId" value={dispute.id} />
                  <input
                    type="text"
                    name="message"
                    required
                    placeholder="Type your response to the arbitrator..."
                    className="flex-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500 font-medium"
                  />
                  <Button
                    type="submit"
                    size="sm"
                    className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl px-4 h-10 cursor-pointer gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5" /> Send
                  </Button>
                </form>
              </div>
            ) : (
              <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                {dispute.resolution_notes && (
                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs space-y-1">
                    <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                      Arbitration Decision &amp; Basis
                    </p>
                    <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
                      {dispute.resolution_notes}
                    </p>
                  </div>
                )}
                <p className="text-xs text-slate-500 dark:text-slate-400 text-center">
                  This dispute case is closed and no longer accepts new direct replies.
                </p>
                {(dispute.buyer_id === user.id || dispute.seller_id === user.id) && (
                  <DisputeAppealPanel
                    disputeId={dispute.id}
                    alreadyAppealed={Boolean(existingAppeal)}
                  />
                )}
              </div>
            )}
          </div>

          {/* Right Column: Order Summary Card (4 cols) */}
          <div className="lg:col-span-4 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-2xs">
            <h3 className="font-black text-xs uppercase tracking-wider text-slate-400">
              Order Summary
            </h3>

            {product && (
              <div className="flex gap-3 items-center">
                <div className="w-14 h-14 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 overflow-hidden flex items-center justify-center shrink-0">
                  {product.images?.[0] ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={product.images[0]}
                      alt={product.title}
                      className="w-full h-full object-contain p-1"
                    />
                  ) : (
                    <Package className="w-5 h-5 text-slate-400" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <h4 className="text-xs font-bold truncate">{product.title}</h4>
                  <p className="text-xs font-black text-blue-600 dark:text-blue-400 mt-0.5">
                    ₦{Number(product.price).toLocaleString()}
                  </p>
                </div>
              </div>
            )}

            <div className="border-t border-slate-100 dark:border-slate-800 pt-3 space-y-2 text-xs text-slate-500">
              <div className="flex justify-between gap-2">
                <span>Seller:</span>
                <span className="font-bold text-slate-900 dark:text-slate-100 text-right">
                  {order?.seller?.business_name ||
                    dispute.seller?.business_name ||
                    'Vendor'}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Order No:</span>
                <span className="font-mono">
                  {order?.order_number || dispute.order_id.slice(0, 8)}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Requested Remedy:</span>
                <span className="font-bold text-red-600 capitalize">
                  {String(dispute.requested_remedy || 'refund').replace(
                    /_/g,
                    ' '
                  )}
                </span>
              </div>
            </div>

            <Link
              href={`/orders/${dispute.order_id}`}
              className="flex items-center justify-center w-full text-xs font-bold rounded-xl h-10 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
            >
              View Full Order Details
            </Link>
          </div>
        </div>
      </main>
    </div>
  )
}
