'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { createDeliveryJobFromOrder } from '@/app/actions/delivery'
import { Button } from '@/components/ui/button'
import {
  Truck,
  X,
  Loader2,
  CheckCircle2,
  AlertCircle,
  MapPin,
  Phone,
  Camera,
  ShieldCheck,
  Package,
  Trash2,
} from 'lucide-react'

export interface DispatchModalProps {
  order?: {
    id?: string
    order_number?: string
    payment_reference?: string
    delivery_area?: string
    delivery_address?: string
    buyer_name?: string
    buyer?: {
      full_name?: string
      district?: string
      street_address?: string
    } | null
  }
  orderId?: string
  orderNumber?: string
  buyerName?: string
  deliveryArea?: string
  deliveryAddress?: string
}

const CONDITION_CHECKS = [
  'Device powers on & tested',
  'Physical condition matches listing',
  'All stated accessories included',
  'Tamper-evident packaging sealed',
]

export function DispatchModal({
  order,
  orderId,
  orderNumber,
  buyerName,
  deliveryArea,
  deliveryAddress,
}: DispatchModalProps) {
  const router = useRouter()
  const supabase = createClient()

  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [dispatchedData, setDispatchedData] = useState<{
    jobNumber?: string
    deliveryRef?: string
  } | null>(null)

  const resolvedOrderId = orderId || order?.id || ''
  const resolvedOrderNumber =
    orderNumber ||
    order?.order_number ||
    order?.payment_reference ||
    resolvedOrderId.slice(0, 8)
  const resolvedBuyerName =
    buyerName || order?.buyer?.full_name || order?.buyer_name || 'Buyer'
  const resolvedDeliveryArea =
    deliveryArea || order?.delivery_area || order?.buyer?.district || ''
  const resolvedDeliveryAddress =
    deliveryAddress ||
    order?.delivery_address ||
    order?.buyer?.street_address ||
    resolvedDeliveryArea ||
    'Abuja'

  const [pickupAddress, setPickupAddress] = useState('')
  const [courierName, setCourierName] = useState('')
  const [courierPhone, setCourierPhone] = useState('')
  const [serialImei, setSerialImei] = useState('')
  const [checkedItems, setCheckedItems] = useState<string[]>([
    CONDITION_CHECKS[0],
    CONDITION_CHECKS[1],
  ])
  const [conditionNotes, setConditionNotes] = useState('')
  const [productPhotos, setProductPhotos] = useState<string[]>([])
  const [packagingPhotoUrl, setPackagingPhotoUrl] = useState('')
  const [sellerNotes, setSellerNotes] = useState('')

  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
        setDispatchedData(null)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open])

  function toggleCheck(item: string) {
    setCheckedItems((prev) =>
      prev.includes(item) ? prev.filter((c) => c !== item) : [...prev, item]
    )
  }

  async function uploadPhoto(file: File, folder: string): Promise<string | null> {
    if (!file.type.startsWith('image/')) {
      setError('Please upload valid image files (JPG, PNG, or WebP).')
      return null
    }
    if (file.size > 6 * 1024 * 1024) {
      setError('Each photo must be 6MB or smaller.')
      return null
    }
    setUploading(true)
    setError(null)
    try {
      const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg'
      const path = `${folder}/${resolvedOrderId}-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 7)}.${ext}`
      const { error: uploadErr } = await supabase.storage
        .from('products')
        .upload(path, file, { upsert: true })
      if (uploadErr) {
        setError(`Photo upload failed: ${uploadErr.message}`)
        return null
      }
      const { data: pub } = supabase.storage.from('products').getPublicUrl(path)
      return pub.publicUrl
    } finally {
      setUploading(false)
    }
  }

  async function handleProductPhotoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []).slice(0, 4 - productPhotos.length)
    for (const f of files) {
      const url = await uploadPhoto(f, 'dispatch/products')
      if (url) setProductPhotos((prev) => [...prev, url])
    }
    e.target.value = ''
  }

  async function handlePackagingPhotoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    const url = await uploadPhoto(file, 'dispatch/packaging')
    if (url) setPackagingPhotoUrl(url)
    e.target.value = ''
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!resolvedOrderId) {
      setError('Order identifier is missing.')
      return
    }

    setLoading(true)
    setError(null)

    const conditionSummary = [
      ...checkedItems,
      conditionNotes.trim() ? `Note: ${conditionNotes.trim()}` : '',
    ]
      .filter(Boolean)
      .join(' • ')

    const res = await createDeliveryJobFromOrder({
      orderId: resolvedOrderId,
      pickupAddress: pickupAddress.trim(),
      courierName: courierName.trim(),
      courierPhone: courierPhone.trim(),
      sellerNotes: sellerNotes.trim(),
      serialImei: serialImei.trim(),
      conditionSummary,
      preDispatchPhotos: productPhotos,
      packagingPhotoUrl,
    })

    setLoading(false)

    if (res?.error) {
      setError(res.error)
      return
    }

    setDispatchedData({
      jobNumber:
        res.jobNumber || `SB-${resolvedOrderId.slice(0, 8).toUpperCase()}`,
      deliveryRef:
        res.deliveryRef || `DL-${resolvedOrderId.replace(/-/g, '').slice(0, 6).toUpperCase()}`,
    })
    router.refresh()
  }

  return (
    <>
      <Button
        type="button"
        size="sm"
        onClick={() => setOpen(true)}
        className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl h-9 px-3.5 gap-1.5 cursor-pointer shadow-2xs"
      >
        <Truck className="w-3.5 h-3.5" />
        <span>Ready for Pickup</span>
      </Button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setOpen(false)
              setDispatchedData(null)
            }
          }}
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 max-w-lg w-full max-h-[90dvh] overflow-y-auto shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  Pre-Dispatch Evidence &amp; Ready for Pickup
                </h3>
                <p className="text-[11px] text-slate-400 font-mono">
                  Order #{resolvedOrderNumber}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close dispatch modal"
                onClick={() => {
                  setOpen(false)
                  setDispatchedData(null)
                }}
                className="p-2 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
                <span>{error}</span>
              </div>
            )}

            {dispatchedData ? (
              <div className="space-y-4 py-2">
                <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 space-y-2 text-xs">
                  <div className="flex items-center gap-2 font-bold text-emerald-800 dark:text-emerald-200">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Order Marked Ready for Pickup</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-1 font-mono text-[11px]">
                    <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-900">
                      <span className="text-[10px] uppercase text-slate-400 block font-sans">
                        Order Ref
                      </span>
                      <strong className="text-slate-900 dark:text-white">
                        {dispatchedData.jobNumber}
                      </strong>
                    </div>
                    <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-900">
                      <span className="text-[10px] uppercase text-slate-400 block font-sans">
                        Linked Delivery Ref
                      </span>
                      <strong className="text-blue-600 dark:text-blue-400">
                        {dispatchedData.deliveryRef}
                      </strong>
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 pt-1 leading-relaxed">
                    Your pre-dispatch evidence is permanently attached to this order. A BenchTech delivery partner will confirm pickup and collect the buyer&apos;s secret handover OTP directly from the buyer upon inspection.
                  </p>
                </div>

                <Button
                  type="button"
                  onClick={() => {
                    setOpen(false)
                    setDispatchedData(null)
                    router.refresh()
                  }}
                  className="w-full h-10 bg-slate-950 dark:bg-slate-800 text-white font-bold text-xs rounded-xl cursor-pointer"
                >
                  Done
                </Button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4 text-xs">
                {/* Destination Summary */}
                <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 space-y-1">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">
                    Dropoff Destination
                  </span>
                  <p className="font-bold text-slate-900 dark:text-white">
                    {resolvedBuyerName}
                  </p>
                  <p className="text-slate-500 dark:text-slate-400 flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                    <span>{resolvedDeliveryAddress}</span>
                  </p>
                </div>

                {/* Pre-Dispatch Evidence Section (Spec §4) */}
                <div className="p-3.5 rounded-2xl bg-blue-50/60 dark:bg-blue-950/20 border border-blue-200/70 dark:border-blue-900/60 space-y-3">
                  <div className="flex items-center gap-1.5 font-black text-blue-900 dark:text-blue-200">
                    <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                    <span>Seller Pre-Dispatch Evidence</span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                    Documenting the hardware serial number, condition, and sealed package protects you if a transit or buyer dispute occurs.
                  </p>

                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Serial Number / IMEI (Where Applicable)
                    </label>
                    <input
                      type="text"
                      value={serialImei}
                      onChange={(e) => setSerialImei(e.target.value)}
                      placeholder="e.g. C02X9123JGH5 or IMEI 3548..."
                      className="w-full h-10 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-xs"
                    />
                  </div>

                  {/* Condition Checklist */}
                  <div className="space-y-1.5">
                    <span className="block font-bold text-slate-700 dark:text-slate-300">
                      Pre-Handover Condition Checklist
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {CONDITION_CHECKS.map((item) => (
                        <label
                          key={item}
                          className="flex items-center gap-2 p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={checkedItems.includes(item)}
                            onChange={() => toggleCheck(item)}
                            className="rounded border-slate-300 text-blue-600"
                          />
                          <span className="text-[11px] text-slate-700 dark:text-slate-300">
                            {item}
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>

                  {/* Product & Packaging Photo Uploads */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="block font-bold text-slate-700 dark:text-slate-300">
                        Device Photos ({productPhotos.length}/4)
                      </label>
                      <label className="flex items-center justify-center gap-1.5 h-10 px-3 rounded-xl border border-dashed border-blue-300 dark:border-blue-800 bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-300 font-bold cursor-pointer hover:bg-blue-50 dark:hover:bg-blue-950/40">
                        <Camera className="w-3.5 h-3.5" />
                        <span>{uploading ? 'Uploading...' : 'Upload Device Photo'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          multiple
                          disabled={uploading || productPhotos.length >= 4}
                          onChange={handleProductPhotoChange}
                          className="hidden"
                        />
                      </label>
                      {productPhotos.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {productPhotos.map((url, idx) => (
                            <div
                              key={url}
                              className="relative w-12 h-12 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={url}
                                alt={`Device ${idx + 1}`}
                                className="w-full h-full object-cover"
                              />
                              <button
                                type="button"
                                aria-label="Remove device photo"
                                onClick={() =>
                                  setProductPhotos((prev) =>
                                    prev.filter((_, i) => i !== idx)
                                  )
                                }
                                className="absolute top-0.5 right-0.5 p-0.5 rounded bg-black/70 text-white"
                              >
                                <Trash2 className="w-2.5 h-2.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <label className="block font-bold text-slate-700 dark:text-slate-300">
                        Sealed Packaging Photo
                      </label>
                      <label className="flex items-center justify-center gap-1.5 h-10 px-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 font-bold cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                        <Package className="w-3.5 h-3.5" />
                        <span>
                          {packagingPhotoUrl ? 'Replace Box Photo' : 'Upload Seal Photo'}
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          disabled={uploading}
                          onChange={handlePackagingPhotoChange}
                          className="hidden"
                        />
                      </label>
                      {packagingPhotoUrl && (
                        <div className="relative w-12 h-12 rounded-lg overflow-hidden border border-emerald-300 dark:border-emerald-800 mt-1">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={packagingPhotoUrl}
                            alt="Sealed packaging"
                            className="w-full h-full object-cover"
                          />
                          <button
                            type="button"
                            aria-label="Remove packaging photo"
                            onClick={() => setPackagingPhotoUrl('')}
                            className="absolute top-0.5 right-0.5 p-0.5 rounded bg-black/70 text-white"
                          >
                            <Trash2 className="w-2.5 h-2.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Additional Condition Details (Optional)
                    </label>
                    <input
                      type="text"
                      value={conditionNotes}
                      onChange={(e) => setConditionNotes(e.target.value)}
                      placeholder="e.g. Battery health 94%, original 65W charger in box"
                      className="w-full h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                    />
                  </div>
                </div>

                {/* Pickup & Logistics Details */}
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Store Pickup Address
                  </label>
                  <input
                    type="text"
                    required
                    value={pickupAddress}
                    onChange={(e) => setPickupAddress(e.target.value)}
                    placeholder="e.g. Shop B12, Banex Plaza, Wuse 2, Abuja"
                    className="w-full h-10 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-medium"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Preferred Rider / Dispatcher (Optional)
                    </label>
                    <input
                      type="text"
                      value={courierName}
                      onChange={(e) => setCourierName(e.target.value)}
                      placeholder="Leave blank for fleet pool"
                      className="w-full h-10 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-medium"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Rider Phone (Optional)
                    </label>
                    <div className="relative">
                      <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="tel"
                        value={courierPhone}
                        onChange={(e) => setCourierPhone(e.target.value)}
                        placeholder="080..."
                        className="w-full h-10 pl-8 pr-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-medium"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Pickup Instructions (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={sellerNotes}
                    onChange={(e) => setSellerNotes(e.target.value)}
                    placeholder="Gate pass info, ask for store manager..."
                    className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-medium"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setOpen(false)}
                    className="text-xs font-bold rounded-xl h-10 px-4 cursor-pointer"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    size="sm"
                    disabled={loading || uploading}
                    className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl h-10 px-5 cursor-pointer gap-1.5"
                  >
                    {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Submit Evidence &amp; Mark Ready</span>
                  </Button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  )
}
