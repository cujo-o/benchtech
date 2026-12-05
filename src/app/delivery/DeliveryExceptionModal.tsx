'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { reportDeliveryExceptionAction } from '@/app/actions/delivery'
import { Button } from '@/components/ui/button'
import { AlertTriangle, X, Loader2, Camera, Trash2 } from 'lucide-react'

const EXCEPTION_REASONS = [
  'Buyer unavailable',
  'Wrong address',
  'Buyer refuses package',
  'Package appears damaged',
  'Seller provided the wrong package',
  'Delivery failed',
  'Recipient information problem',
  'Other delivery issue',
]

export function DeliveryExceptionModal({
  orderId,
  orderRef,
  delivery,
  order,
}: {
  orderId?: string
  orderRef?: string
  delivery?: { order_id?: string; id?: string; order_number?: string }
  order?: { id?: string; order_number?: string }
}) {
  const router = useRouter()
  const supabase = createClient()

  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [evidencePhotoUrl, setEvidencePhotoUrl] = useState('')
  const [error, setError] = useState<string | null>(null)

  const resolvedOrderId =
    orderId || delivery?.order_id || delivery?.id || order?.id || ''
  const resolvedRef =
    orderRef ||
    order?.order_number ||
    delivery?.order_number ||
    resolvedOrderId.slice(0, 8)

  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open])

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setError('Please select a valid image file.')
      return
    }
    if (file.size > 6 * 1024 * 1024) {
      setError('Photo must be 6MB or smaller.')
      return
    }
    setUploading(true)
    setError(null)
    try {
      const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg'
      const path = `delivery-exceptions/${resolvedOrderId}-${Date.now()}.${ext}`
      const { error: upErr } = await supabase.storage
        .from('products')
        .upload(path, file, { upsert: true })
      if (upErr) {
        setError(`Could not upload photo: ${upErr.message}`)
        return
      }
      const { data: pub } = supabase.storage.from('products').getPublicUrl(path)
      setEvidencePhotoUrl(pub.publicUrl)
    } finally {
      setUploading(false)
      e.target.value = ''
    }
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setLoading(true)
    setError(null)

    const formData = new FormData(e.currentTarget)
    formData.set('orderId', resolvedOrderId)
    if (evidencePhotoUrl) {
      formData.set('evidencePhotoUrl', evidencePhotoUrl)
    }

    const res = await reportDeliveryExceptionAction(formData)
    setLoading(false)

    if (res?.error) {
      setError(res.error)
      return
    }

    setOpen(false)
    setEvidencePhotoUrl('')
    router.refresh()
  }

  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={() => setOpen(true)}
        className="text-xs font-bold rounded-xl h-10 px-3.5 border-amber-300 dark:border-amber-800 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 gap-1.5 cursor-pointer"
      >
        <AlertTriangle className="w-3.5 h-3.5" />
        <span>Report Exception</span>
      </Button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false)
          }}
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 max-w-md w-full max-h-[90dvh] overflow-y-auto shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  Log Delivery Exception
                </h3>
                <p className="text-[11px] text-slate-400 font-mono">
                  Order #{resolvedRef}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close exception modal"
                onClick={() => setOpen(false)}
                className="p-2 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 font-semibold">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Exception Type
                </label>
                <select
                  name="reason"
                  required
                  className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-medium text-slate-900 dark:text-white"
                >
                  {EXCEPTION_REASONS.map((reason) => (
                    <option key={reason} value={reason}>
                      {reason}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Field Notes
                </label>
                <textarea
                  name="notes"
                  required
                  rows={3}
                  placeholder="Describe the condition, buyer refusal, wrong package, or address issue..."
                  className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-medium text-slate-900 dark:text-white"
                />
              </div>

              <div className="space-y-2">
                <label className="block font-bold text-slate-700 dark:text-slate-300">
                  Photo Evidence (Recommended for damage / wrong package)
                </label>
                <label className="flex items-center justify-center gap-2 h-10 px-3 rounded-xl border border-dashed border-amber-300 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/20 text-amber-800 dark:text-amber-300 font-bold cursor-pointer">
                  <Camera className="w-4 h-4" />
                  <span>
                    {uploading
                      ? 'Uploading photo...'
                      : evidencePhotoUrl
                      ? 'Replace Evidence Photo'
                      : 'Upload Evidence Photo'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    disabled={uploading}
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                </label>
                {evidencePhotoUrl && (
                  <div className="relative w-20 h-20 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={evidencePhotoUrl}
                      alt="Delivery exception evidence"
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      aria-label="Remove evidence photo"
                      onClick={() => setEvidencePhotoUrl('')}
                      className="absolute top-1 right-1 p-1 rounded-md bg-black/70 text-white"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                )}
              </div>

              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                Logging an exception flags the order for operations review and keeps the seller&apos;s product payout on hold until resolved.
              </p>

              <div className="flex items-center justify-end gap-2 pt-2">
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
                  className="bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-xl h-10 px-4 cursor-pointer gap-1.5"
                >
                  {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Submit Exception</span>
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  )
}
