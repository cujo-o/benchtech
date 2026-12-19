'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { uploadPlatformFile } from '@/lib/uploads/uploadFile'
import {
  toggleDeliveryOnlineStatusAction,
  claimDeliveryOrderAction,
  confirmPickupWithEvidenceAction,
  markDeliveryArrivedAction,
  verifyDeliveryHandoverAction,
} from '@/app/actions/delivery'
import { DeliveryExceptionModal } from './DeliveryExceptionModal'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Truck,
  MapPin,
  Phone,
  Package,
  CheckCircle2,
  Store,
  User,
  UserCheck,
  AlertTriangle,
  Navigation,
  Camera,
  Loader2,
  Wallet,
  ShieldCheck,
  Power,
  X,
  Info,
} from 'lucide-react'

export interface DeliveryOrderItem {
  id: string
  order_number?: string | null
  payment_reference?: string | null
  deliveryRef: string
  created_at: string
  delivered_at?: string | null
  order_status?: string | null
  delivery_status?: string | null
  delivery_method?: string | null
  delivery_address?: string | null
  delivery_area?: string | null
  delivery_exception?: string | null
  courier_id?: string | null
  delivererName?: string | null
  hasPickupEvidence: boolean
  product?: {
    id?: string
    title?: string
    price?: number
    condition?: string
  } | null
  buyer?: {
    full_name?: string
    phone?: string
    district?: string
    street_address?: string
  } | null
  seller?: {
    business_name?: string
    full_name?: string
    phone?: string
    district?: string
    street_address?: string
  } | null
}

export interface DeliveryEarningRow {
  id: string
  orderId: string
  orderNumber: string
  deliveryRef: string
  deliveryFeeTotal: number
  splitPercent: number
  earningAmount: number
  status: 'payable' | 'paid'
  earnedAt: string
}

interface DeliveryHubClientProps {
  userId: string
  delivererName: string
  isAdmin: boolean
  initialOnline: boolean
  initialTab: string
  approvedProofMethod: string
  deliveryFeeNaira: number
  deliveryPartnerSplitPercent: number
  myActiveDeliveries: DeliveryOrderItem[]
  availablePool: DeliveryOrderItem[]
  completedDeliveries: DeliveryOrderItem[]
  earnings: DeliveryEarningRow[]
}

function mapsHref(address: string) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    address.includes('Abuja') ? address : `${address}, Abuja, Nigeria`
  )}`
}

export function DeliveryHubClient({
  userId,
  delivererName,
  isAdmin,
  initialOnline,
  initialTab,
  approvedProofMethod,
  deliveryFeeNaira,
  deliveryPartnerSplitPercent,
  myActiveDeliveries,
  availablePool,
  completedDeliveries,
  earnings,
}: DeliveryHubClientProps) {
  const router = useRouter()

  const [isOnline, setIsOnline] = useState(initialOnline)
  const [togglingOnline, setTogglingOnline] = useState(false)
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{
    orderId?: string
    type: 'error' | 'success'
    message: string
  } | null>(null)

  // Pickup Evidence Modal State
  const [pickupModalOrder, setPickupModalOrder] =
    useState<DeliveryOrderItem | null>(null)
  const [pickupPhotoUrl, setPickupPhotoUrl] = useState('')
  const [pickupNote, setPickupNote] = useState('Package sealed and matches order ref')
  const [sellerConfirmed, setSellerConfirmed] = useState(true)
  const [uploadingPhoto, setUploadingPhoto] = useState(false)

  // Handover Proof State per order
  const [otpByOrder, setOtpByOrder] = useState<Record<string, string>>({})
  const [handoverPhotoByOrder, setHandoverPhotoByOrder] = useState<
    Record<string, string>
  >({})
  const [signatureByOrder, setSignatureByOrder] = useState<
    Record<string, string>
  >({})

  const activeTab = ['active', 'available', 'completed', 'earnings'].includes(
    initialTab
  )
    ? initialTab
    : 'active'

  const payableTotal = earnings
    .filter((e) => e.status === 'payable')
    .reduce((sum, e) => sum + e.earningAmount, 0)
  const paidTotal = earnings
    .filter((e) => e.status === 'paid')
    .reduce((sum, e) => sum + e.earningAmount, 0)

  async function handleToggleOnline() {
    setTogglingOnline(true)
    setFeedback(null)
    const next = !isOnline
    const res = await toggleDeliveryOnlineStatusAction(next)
    setTogglingOnline(false)
    if (res.error) {
      setFeedback({ type: 'error', message: res.error })
      return
    }
    setIsOnline(next)
    setFeedback({
      type: 'success',
      message: next
        ? 'You are now Online and eligible to accept Abuja delivery jobs.'
        : 'You are now Offline. New dispatch runs will not be pushed to you.',
    })
  }

  async function uploadEvidenceImage(file: File, folder: string): Promise<string | null> {
    if (!file.type.startsWith('image/')) {
      setFeedback({ type: 'error', message: 'Please select a valid image file.' })
      return null
    }
    if (file.size > 8 * 1024 * 1024) {
      setFeedback({ type: 'error', message: 'Photo must be 8MB or smaller.' })
      return null
    }
    setUploadingPhoto(true)
    try {
      const { url } = await uploadPlatformFile({
        file,
        scope: 'public',
        folder,
      })
      return url
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Photo upload failed.',
      })
      return null
    } finally {
      setUploadingPhoto(false)
    }
  }

  async function handleClaim(orderId: string) {
    setBusyOrderId(orderId)
    setFeedback(null)
    const res = await claimDeliveryOrderAction(orderId)
    setBusyOrderId(null)
    if (res.error) {
      setFeedback({ orderId, type: 'error', message: res.error })
      return
    }
    setFeedback({
      orderId,
      type: 'success',
      message: 'Delivery run claimed. Navigate to seller and capture pickup evidence.',
    })
    router.refresh()
  }

  async function handleConfirmPickup(e: React.FormEvent) {
    e.preventDefault()
    if (!pickupModalOrder) return
    setBusyOrderId(pickupModalOrder.id)
    setFeedback(null)
    const res = await confirmPickupWithEvidenceAction({
      orderId: pickupModalOrder.id,
      packagePhotoUrl: pickupPhotoUrl || undefined,
      packageSealNote: pickupNote.trim(),
      sellerConfirmed,
    })
    setBusyOrderId(null)
    if (res.error) {
      setFeedback({
        orderId: pickupModalOrder.id,
        type: 'error',
        message: res.error,
      })
      return
    }
    const orderId = pickupModalOrder.id
    setPickupModalOrder(null)
    setPickupPhotoUrl('')
    setFeedback({
      orderId,
      type: 'success',
      message: 'Pickup evidence saved. Delivery status updated to In Transit.',
    })
    router.refresh()
  }

  async function handleMarkArrived(orderId: string) {
    setBusyOrderId(orderId)
    setFeedback(null)
    const res = await markDeliveryArrivedAction(orderId)
    setBusyOrderId(null)
    if (res.error) {
      setFeedback({ orderId, type: 'error', message: res.error })
      return
    }
    setFeedback({
      orderId,
      type: 'success',
      message:
        'Arrival logged. Ask the buyer to inspect the hardware and provide their 6-digit handover OTP.',
    })
    router.refresh()
  }

  async function handleVerifyHandover(e: React.FormEvent, orderId: string) {
    e.preventDefault()
    const otp = (otpByOrder[orderId] || '').trim()
    if (!otp) {
      setFeedback({
        orderId,
        type: 'error',
        message: 'Enter the buyer’s 6-digit Handover OTP to verify delivery.',
      })
      return
    }
    setBusyOrderId(orderId)
    setFeedback(null)
    const fd = new FormData()
    fd.set('orderId', orderId)
    fd.set('otp', otp)
    if (handoverPhotoByOrder[orderId]) {
      fd.set('deliveryPhotoUrl', handoverPhotoByOrder[orderId])
    }
    if (signatureByOrder[orderId]) {
      fd.set('recipientSignature', signatureByOrder[orderId])
    }

    const res = await verifyDeliveryHandoverAction(fd)
    setBusyOrderId(null)
    if (res.error) {
      setFeedback({ orderId, type: 'error', message: res.error })
      return
    }
    setFeedback({
      orderId,
      type: 'success',
      message:
        res.partnerEarning && res.partnerEarning > 0
          ? `Delivery verified! ₦${res.partnerEarning.toLocaleString()} credited to your Delivery Partner Earnings.`
          : 'Delivery verified and buyer protection period started.',
    })
    router.refresh()
  }

  const displayedOrders =
    activeTab === 'available'
      ? availablePool
      : activeTab === 'completed'
      ? completedDeliveries
      : myActiveDeliveries

  return (
    <main className="max-w-6xl w-full mx-auto px-3 sm:px-6 py-5 sm:py-8 space-y-5">
      {/* Header + Go Online / Offline Toggle (Spec §7) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-4 sm:p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <div className="p-2 rounded-2xl bg-sky-600 text-white">
              <Truck className="w-5 h-5" />
            </div>
            <h1 className="text-lg sm:text-2xl font-black tracking-tight text-slate-900 dark:text-white">
              Abuja Delivery &amp; Logistics Hub
            </h1>
            <Badge className="bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-300 border border-sky-200 dark:border-sky-800 text-[10px] font-bold">
              {delivererName}
            </Badge>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Accept dispatch jobs, capture pickup evidence, verify buyer handover proof, and track your delivery partner earnings.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            type="button"
            disabled={togglingOnline}
            onClick={handleToggleOnline}
            className={`h-10 px-4 rounded-xl text-xs font-bold gap-2 cursor-pointer ${
              isOnline
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                : 'bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200'
            }`}
          >
            {togglingOnline ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Power className="w-3.5 h-3.5" />
            )}
            <span>{isOnline ? 'Online — Accepting Jobs' : 'Offline — Go Online'}</span>
          </Button>

          {isAdmin && (
            <Link href="/admin/orders">
              <Button
                size="sm"
                variant="outline"
                className="text-xs font-bold rounded-xl h-10 border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                Admin Orders
              </Button>
            </Link>
          )}
        </div>
      </div>

      {/* Global Feedback Banner */}
      {feedback && !feedback.orderId && (
        <div
          className={`p-3.5 rounded-2xl border text-xs font-semibold flex items-center justify-between gap-2 ${
            feedback.type === 'error'
              ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-700 dark:text-red-300'
              : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200'
          }`}
        >
          <span>{feedback.message}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-1 opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-3xl p-4 shadow-xs">
          <span className="text-[10px] font-bold uppercase text-slate-400 block">
            My Active Runs
          </span>
          <p className="text-xl sm:text-2xl font-black text-sky-600 dark:text-sky-400 mt-1">
            {myActiveDeliveries.length}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-3xl p-4 shadow-xs">
          <span className="text-[10px] font-bold uppercase text-slate-400 block">
            Available Pickups
          </span>
          <p className="text-xl sm:text-2xl font-black text-amber-600 dark:text-amber-400 mt-1">
            {availablePool.length}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-3xl p-4 shadow-xs">
          <span className="text-[10px] font-bold uppercase text-slate-400 block">
            Completed Runs
          </span>
          <p className="text-xl sm:text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
            {completedDeliveries.length}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-3xl p-4 shadow-xs">
          <span className="text-[10px] font-bold uppercase text-slate-400 block">
            Payable Earnings
          </span>
          <p className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-1">
            ₦{payableTotal.toLocaleString()}
          </p>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {[
          { id: 'active', label: `Active Runs (${myActiveDeliveries.length})` },
          { id: 'available', label: `Available Pickups (${availablePool.length})` },
          { id: 'completed', label: `Completed (${completedDeliveries.length})` },
          { id: 'earnings', label: `Partner Earnings (₦${payableTotal.toLocaleString()})` },
        ].map((tab) => (
          <Link
            key={tab.id}
            href={`/delivery?tab=${tab.id}`}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold shrink-0 transition ${
              activeTab === tab.id
                ? 'bg-blue-600 text-white shadow-2xs'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            {tab.label}
          </Link>
        ))}
      </div>

      {/* EARNINGS TAB (Spec §22, §23 & Final Rule) */}
      {activeTab === 'earnings' ? (
        <div className="space-y-4">
          <div className="p-4 sm:p-5 rounded-3xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 flex items-start gap-3 text-xs">
            <Info className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
            <div className="space-y-1 text-blue-950 dark:text-blue-100">
              <p className="font-bold">
                Delivery Partner Earnings Policy (Separate from Seller Product Payout Hold)
              </p>
              <p className="text-blue-800/90 dark:text-blue-200/80 leading-relaxed">
                Current configured logistics allocation: <strong>{deliveryPartnerSplitPercent}%</strong> of each ₦
                {deliveryFeeNaira.toLocaleString()} delivery fee. Once approved delivery proof is verified, your delivery earning becomes payable under the delivery-partner payout schedule — it is never held or cancelled by seller buyer-protection periods or buyer-seller product disputes.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">
                Payable Balance
              </span>
              <p className="text-xl font-black text-blue-600 dark:text-blue-400 mt-1">
                ₦{payableTotal.toLocaleString()}
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">
                Paid Out to Date
              </span>
              <p className="text-xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
                ₦{paidTotal.toLocaleString()}
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">
                Verified Deliveries Logged
              </span>
              <p className="text-xl font-black text-slate-900 dark:text-white mt-1">
                {earnings.length}
              </p>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
              <Wallet className="w-4 h-4 text-blue-600" />
              <h2 className="text-sm font-black">Delivery Earnings Ledger</h2>
            </div>
            {earnings.length > 0 ? (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {earnings.map((row) => (
                  <div
                    key={row.id}
                    className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-0.5">
                      <p className="font-mono font-bold text-slate-900 dark:text-white">
                        #{row.deliveryRef}{' '}
                        <span className="text-slate-400 font-normal">
                          (Order #{row.orderNumber})
                        </span>
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {new Date(row.earnedAt).toLocaleString('en-NG')} •{' '}
                        {row.splitPercent}% of ₦{row.deliveryFeeTotal.toLocaleString()} fee
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-black text-sm text-slate-900 dark:text-white">
                        ₦{row.earningAmount.toLocaleString()}
                      </span>
                      <Badge
                        className={`text-[10px] font-bold uppercase ${
                          row.status === 'paid'
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                            : 'bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300'
                        }`}
                      >
                        {row.status}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-10 text-center text-xs text-slate-400">
                Complete a verified delivery handover to see your partner earnings here.
              </div>
            )}
          </div>
        </div>
      ) : (
        /* DELIVERY CARDS LIST */
        <div className="space-y-4">
          {displayedOrders.length > 0 ? (
            displayedOrders.map((order) => {
              const orderRef =
                order.order_number || order.payment_reference || order.id.slice(0, 8)
              const isVerified = order.delivery_status === 'verified'
              const isArrived =
                order.delivery_status === 'arrived' ||
                order.delivery_status === 'evidence_received' ||
                order.order_status === 'arrived'
              const isInTransit =
                !isArrived &&
                (order.delivery_status === 'in_transit' ||
                  order.order_status === 'in_transit' ||
                  order.hasPickupEvidence)
              const isException =
                order.delivery_status === 'exception' ||
                order.delivery_status === 'disputed' ||
                Boolean(order.delivery_exception)
              const isAssignedToMe = order.courier_id === userId
              const canAct = isAssignedToMe || isAdmin
              const isBusy = busyOrderId === order.id

              const pickupLoc = [
                order.seller?.street_address,
                order.seller?.district || 'Abuja',
              ]
                .filter(Boolean)
                .join(', ')
              const dropoffLoc =
                order.delivery_address ||
                order.buyer?.street_address ||
                order.delivery_area ||
                order.buyer?.district ||
                'Abuja'

              return (
                <div
                  key={order.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-4 sm:p-6 shadow-xs space-y-4"
                >
                  {/* Top Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-black text-xs sm:text-sm text-slate-900 dark:text-white">
                        #{orderRef}
                      </span>
                      <Badge className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono text-[10px]">
                        {order.deliveryRef}
                      </Badge>
                      <span className="text-[11px] text-slate-400">
                        • {new Date(order.created_at).toLocaleDateString('en-NG')}
                      </span>
                      {order.delivererName && (
                        <Badge className="bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-[10px] font-bold flex items-center gap-1">
                          <UserCheck className="w-3 h-3 text-sky-600 dark:text-sky-400" />
                          <span>
                            {isVerified ? 'Delivered By:' : 'Courier:'}{' '}
                            {order.delivererName}
                          </span>
                        </Badge>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {order.delivery_exception && (
                        <Badge className="bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-[10px] font-bold">
                          <AlertTriangle className="w-3 h-3 mr-1" />
                          {order.delivery_exception}
                        </Badge>
                      )}
                      <Badge
                        className={`text-[10px] font-bold capitalize ${
                          isVerified
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                            : isException
                            ? 'bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300'
                            : isArrived
                            ? 'bg-purple-50 text-purple-700 dark:bg-purple-950 dark:text-purple-300'
                            : isInTransit
                            ? 'bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300'
                            : 'bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-300'
                        }`}
                      >
                        {order.delivery_status?.replace(/_/g, ' ') || 'Pickup Pending'}
                      </Badge>
                    </div>
                  </div>

                  {/* Per-Order Inline Error / Success Feedback */}
                  {feedback?.orderId === order.id && (
                    <div
                      className={`p-3 rounded-xl border text-xs font-semibold ${
                        feedback.type === 'error'
                          ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-700 dark:text-red-300'
                          : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200'
                      }`}
                    >
                      {feedback.message}
                    </div>
                  )}

                  {/* 3-Column Locations & Item Info */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                    {/* Hardware Item */}
                    <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 space-y-1">
                      <span className="text-[10px] font-black uppercase text-slate-400 flex items-center gap-1">
                        <Package className="w-3 h-3" /> Hardware Package
                      </span>
                      <p className="font-bold text-slate-900 dark:text-white">
                        {order.product?.title || 'Hardware Device'}
                      </p>
                      <p className="text-slate-500 capitalize">
                        Condition: {order.product?.condition?.replace(/_/g, ' ') || 'Used'} •{' '}
                        {order.delivery_method || 'Delivery'}
                      </p>
                      {order.hasPickupEvidence && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-600 dark:text-emerald-400 pt-1">
                          <ShieldCheck className="w-3 h-3" /> Pickup Evidence Logged
                        </span>
                      )}
                    </div>

                    {/* Seller Pickup */}
                    <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 space-y-1.5">
                      <span className="text-[10px] font-black uppercase text-blue-600 dark:text-blue-400 flex items-center gap-1">
                        <Store className="w-3 h-3" /> 1. Pickup from Seller
                      </span>
                      <p className="font-bold text-slate-900 dark:text-white">
                        {order.seller?.business_name || order.seller?.full_name || 'Vendor Store'}
                      </p>
                      <p className="text-slate-500 flex items-start gap-1">
                        <MapPin className="w-3 h-3 shrink-0 mt-0.5" />
                        <span>{pickupLoc}</span>
                      </p>
                      <div className="flex flex-wrap gap-3 pt-1">
                        <a
                          href={mapsHref(pickupLoc)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 font-bold hover:underline"
                        >
                          <Navigation className="w-3 h-3" /> Navigate
                        </a>
                        {order.seller?.phone && (
                          <a
                            href={`tel:${order.seller.phone}`}
                            className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300 font-bold hover:underline"
                          >
                            <Phone className="w-3 h-3" /> {order.seller.phone}
                          </a>
                        )}
                      </div>
                    </div>

                    {/* Buyer Dropoff */}
                    <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 space-y-1.5">
                      <span className="text-[10px] font-black uppercase text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                        <User className="w-3 h-3" /> 2. Deliver to Buyer
                      </span>
                      <p className="font-bold text-slate-900 dark:text-white">
                        {order.buyer?.full_name || 'Buyer'}
                      </p>
                      <p className="text-slate-500 flex items-start gap-1">
                        <MapPin className="w-3 h-3 shrink-0 mt-0.5" />
                        <span>{dropoffLoc}</span>
                      </p>
                      <div className="flex flex-wrap gap-3 pt-1">
                        <a
                          href={mapsHref(dropoffLoc)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-bold hover:underline"
                        >
                          <Navigation className="w-3 h-3" /> Navigate
                        </a>
                        {order.buyer?.phone && (
                          <a
                            href={`tel:${order.buyer.phone}`}
                            className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300 font-bold hover:underline"
                          >
                            <Phone className="w-3 h-3" /> {order.buyer.phone}
                          </a>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Lifecycle Action Area */}
                  {!isVerified && (
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
                      {!order.courier_id ? (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <Button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleClaim(order.id)}
                            className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl h-10 px-4 gap-1.5 cursor-pointer"
                          >
                            {isBusy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Truck className="w-3.5 h-3.5" />
                            )}
                            <span>Accept &amp; Claim Delivery Run</span>
                          </Button>
                          <DeliveryExceptionModal
                            orderId={order.id}
                            orderRef={orderRef}
                          />
                        </div>
                      ) : canAct ? (
                        <div className="space-y-3">
                          {/* Step Buttons: Pickup Evidence -> Mark Arrived */}
                          <div className="flex flex-wrap items-center gap-2">
                            {!isInTransit && !isArrived && (
                              <Button
                                type="button"
                                disabled={isBusy}
                                onClick={() => setPickupModalOrder(order)}
                                className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl h-10 px-4 gap-1.5 cursor-pointer"
                              >
                                <Camera className="w-3.5 h-3.5" />
                                <span>Confirm Pickup &amp; Upload Evidence</span>
                              </Button>
                            )}

                            {isInTransit && (
                              <Button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleMarkArrived(order.id)}
                                className="bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold rounded-xl h-10 px-4 gap-1.5 cursor-pointer"
                              >
                                {isBusy ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <MapPin className="w-3.5 h-3.5" />
                                )}
                                <span>Mark Arrived at Buyer</span>
                              </Button>
                            )}

                            <DeliveryExceptionModal
                              orderId={order.id}
                              orderRef={orderRef}
                            />
                          </div>

                          {/* Approved Delivery Proof Verification Form (Spec §13) */}
                          <form
                            onSubmit={(e) => handleVerifyHandover(e, order.id)}
                            className="p-3.5 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/60 space-y-2.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-[11px] font-black text-emerald-900 dark:text-emerald-200">
                                Complete Handover Proof (Buyer 6-Digit OTP Required
                                {approvedProofMethod === 'otp_and_photo'
                                  ? ' + Handover Photo'
                                  : ''}
                                )
                              </span>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                              <input
                                type="text"
                                inputMode="numeric"
                                autoComplete="one-time-code"
                                maxLength={8}
                                required
                                value={otpByOrder[order.id] || ''}
                                onChange={(e) =>
                                  setOtpByOrder((prev) => ({
                                    ...prev,
                                    [order.id]: e.target.value,
                                  }))
                                }
                                placeholder="6-digit Buyer OTP"
                                className="h-10 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold tracking-widest"
                              />

                              <input
                                type="text"
                                value={signatureByOrder[order.id] || ''}
                                onChange={(e) =>
                                  setSignatureByOrder((prev) => ({
                                    ...prev,
                                    [order.id]: e.target.value,
                                  }))
                                }
                                placeholder="Recipient Name / Note (optional)"
                                className="h-10 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                              />

                              <label className="flex items-center justify-center gap-1.5 h-10 px-3 rounded-xl border border-dashed border-emerald-400 dark:border-emerald-800 bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-300 text-xs font-bold cursor-pointer">
                                <Camera className="w-3.5 h-3.5" />
                                <span>
                                  {handoverPhotoByOrder[order.id]
                                    ? 'Photo Attached ✓'
                                    : approvedProofMethod === 'otp_and_photo'
                                    ? 'Handover Photo *'
                                    : 'Handover Photo'}
                                </span>
                                <input
                                  type="file"
                                  accept="image/*"
                                  disabled={uploadingPhoto}
                                  onChange={async (e) => {
                                    const file = e.target.files?.[0]
                                    if (!file) return
                                    const url = await uploadEvidenceImage(
                                      file,
                                      'delivery-proof'
                                    )
                                    if (url) {
                                      setHandoverPhotoByOrder((prev) => ({
                                        ...prev,
                                        [order.id]: url,
                                      }))
                                    }
                                    e.target.value = ''
                                  }}
                                  className="hidden"
                                />
                              </label>
                            </div>

                            <div className="flex justify-end">
                              <Button
                                type="submit"
                                disabled={isBusy || uploadingPhoto}
                                className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl h-10 px-5 gap-1.5 cursor-pointer"
                              >
                                {isBusy ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                )}
                                <span>Verify Delivery Proof</span>
                              </Button>
                            </div>
                          </form>
                        </div>
                      ) : (
                        <p className="text-xs text-slate-500">
                          Assigned to{' '}
                          <strong className="text-slate-900 dark:text-white">
                            {order.delivererName || 'another courier'}
                          </strong>
                          .
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )
            })
          ) : (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-10 sm:p-12 text-center space-y-3">
              <Truck className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
              <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
                {activeTab === 'active'
                  ? 'You have no active delivery runs'
                  : activeTab === 'available'
                  ? 'No unassigned Abuja pickups right now'
                  : 'No completed handovers recorded yet'}
              </p>
              {activeTab === 'active' && availablePool.length > 0 && (
                <Link
                  href="/delivery?tab=available"
                  className="inline-flex items-center justify-center px-4 h-10 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
                >
                  Browse {availablePool.length} Available Pickup
                  {availablePool.length === 1 ? '' : 's'}
                </Link>
              )}
            </div>
          )}
        </div>
      )}

      {/* PICKUP EVIDENCE MODAL (Spec §9 & §10) */}
      {pickupModalOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPickupModalOrder(null)
          }}
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 max-w-md w-full max-h-[90dvh] overflow-y-auto shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  Confirm Seller Pickup &amp; Evidence
                </h3>
                <p className="text-[11px] font-mono text-slate-400">
                  {pickupModalOrder.deliveryRef} • #
                  {pickupModalOrder.order_number || pickupModalOrder.id.slice(0, 8)}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close pickup modal"
                onClick={() => setPickupModalOrder(null)}
                className="p-2 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmPickup} className="space-y-4 text-xs">
              <div className="space-y-1.5">
                <label className="block font-bold text-slate-700 dark:text-slate-300">
                  Pickup Package / Label Photo
                </label>
                <label className="flex items-center justify-center gap-2 h-11 px-3 rounded-xl border border-dashed border-blue-300 dark:border-blue-800 bg-blue-50/50 dark:bg-blue-950/20 text-blue-700 dark:text-blue-300 font-bold cursor-pointer">
                  <Camera className="w-4 h-4" />
                  <span>
                    {uploadingPhoto
                      ? 'Uploading...'
                      : pickupPhotoUrl
                      ? 'Replace Pickup Photo'
                      : 'Take / Upload Package Photo'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    disabled={uploadingPhoto}
                    onChange={async (e) => {
                      const file = e.target.files?.[0]
                      if (!file) return
                      const url = await uploadEvidenceImage(file, 'pickup-evidence')
                      if (url) setPickupPhotoUrl(url)
                      e.target.value = ''
                    }}
                    className="hidden"
                  />
                </label>
                {pickupPhotoUrl && (
                  <div className="w-20 h-20 rounded-xl overflow-hidden border border-emerald-300 dark:border-emerald-800">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={pickupPhotoUrl}
                      alt="Pickup evidence"
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Package &amp; Seal Inspection Note
                </label>
                <textarea
                  rows={2}
                  required
                  value={pickupNote}
                  onChange={(e) => setPickupNote(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-medium"
                />
              </div>

              <label className="flex items-center gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  required
                  checked={sellerConfirmed}
                  onChange={(e) => setSellerConfirmed(e.target.checked)}
                />
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  Seller physically confirmed handover of this order
                </span>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setPickupModalOrder(null)}
                  className="h-10 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={busyOrderId === pickupModalOrder.id || uploadingPhoto}
                  className="bg-blue-600 hover:bg-blue-700 text-white h-10 px-5 rounded-xl text-xs font-bold gap-1.5 cursor-pointer"
                >
                  {busyOrderId === pickupModalOrder.id && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  )}
                  <span>Confirm Pickup &amp; Start Transit</span>
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  )
}
