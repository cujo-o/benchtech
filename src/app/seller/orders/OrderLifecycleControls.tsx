'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  sellerConfirmOrderAvailabilityAction,
  sellerReportUnableToFulfilAction,
} from '@/app/actions/delivery'
import { Button } from '@/components/ui/button'
import {
  CheckCircle2,
  AlertTriangle,
  Loader2,
  X,
} from 'lucide-react'

const UNABLE_REASONS = [
  'Item sold out / unavailable in store',
  'Device failed pre-dispatch hardware inspection',
  'Item damaged in storage before handover',
  'Unable to source requested specification',
  'Other operational issue',
]

export function OrderLifecycleControls({
  orderId,
  orderNumber,
  orderStatus,
}: {
  orderId: string
  orderNumber?: string | null
  orderStatus?: string | null
}) {
  const router = useRouter()
  const [confirming, setConfirming] = useState(false)
  const [unableOpen, setUnableOpen] = useState(false)
  const [reason, setReason] = useState(UNABLE_REASONS[0])
  const [notes, setNotes] = useState('')
  const [markOutOfStock, setMarkOutOfStock] = useState(true)
  const [submittingUnable, setSubmittingUnable] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const isConfirmed = orderStatus === 'confirmed'

  async function handleConfirm() {
    setError(null)
    setConfirming(true)
    const res = await sellerConfirmOrderAvailabilityAction(orderId)
    setConfirming(false)
    if (res?.error) {
      setError(res.error)
      return
    }
    router.refresh()
  }

  async function handleUnableToFulfil(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setSubmittingUnable(true)
    const fullReason = notes.trim() ? `${reason} — ${notes.trim()}` : reason
    const res = await sellerReportUnableToFulfilAction({
      orderId,
      reason: fullReason,
      markOutOfStock,
    })
    setSubmittingUnable(false)
    if (res?.error) {
      setError(res.error)
      return
    }
    setUnableOpen(false)
    router.refresh()
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {!isConfirmed && (
          <Button
            type="button"
            size="sm"
            disabled={confirming}
            onClick={handleConfirm}
            className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl h-9 px-3.5 gap-1.5 cursor-pointer"
          >
            {confirming ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5" />
            )}
            <span>Confirm Availability</span>
          </Button>
        )}

        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => {
            setError(null)
            setUnableOpen(true)
          }}
          className="border-amber-300 dark:border-amber-800 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 text-xs font-bold rounded-xl h-9 px-3 gap-1.5 cursor-pointer"
        >
          <AlertTriangle className="w-3.5 h-3.5" />
          <span>Unable to Fulfil</span>
        </Button>
      </div>

      {error && !unableOpen && (
        <span className="text-[11px] font-semibold text-red-600">{error}</span>
      )}

      {unableOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setUnableOpen(false)}
        >
          <div
            className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                  <span>Report Unable to Fulfil</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Order {orderNumber || orderId.slice(0, 8)} — This cancels the order and initiates a full buyer refund.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUnableOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs font-semibold text-red-700 dark:text-red-300">
                {error}
              </div>
            )}

            <form onSubmit={handleUnableToFulfil} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Reason for Non-Fulfilment
                </label>
                <select
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-medium"
                >
                  {UNABLE_REASONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Additional Note for Buyer &amp; Support (Optional)
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Provide brief context so BenchTech Support can assist the buyer..."
                  className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                />
              </div>

              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={markOutOfStock}
                  onChange={(e) => setMarkOutOfStock(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded border-slate-300 text-blue-600"
                />
                <span className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                  Set this listing to <strong>0 stock / Paused</strong> so no other buyer can order it until you restock.
                </span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setUnableOpen(false)}
                  className="text-xs font-bold rounded-xl h-9 cursor-pointer"
                >
                  Keep Order
                </Button>
                <Button
                  type="submit"
                  disabled={submittingUnable}
                  className="bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-xl h-9 px-4 gap-1.5 cursor-pointer"
                >
                  {submittingUnable && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Cancel &amp; Refund Buyer</span>
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  )
}
