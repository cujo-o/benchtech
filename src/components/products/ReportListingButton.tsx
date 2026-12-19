'use client'

import { useState } from 'react'
import { Flag, X, Loader2, CheckCircle2, AlertCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { reportSuspiciousListingAction } from '@/app/products/reportActions'

const REPORT_REASONS = [
  { id: 'misleading_specs_or_condition', label: 'Misleading specs or undisclosed defects' },
  { id: 'counterfeit_or_fake', label: 'Suspected counterfeit or fake hardware' },
  { id: 'stolen_or_locked', label: 'Suspected stolen / iCloud or activation-locked device' },
  { id: 'inflated_or_fake_discount', label: 'Fake or misleading discount price' },
  { id: 'off_platform_scam', label: 'Seller requesting payment outside BenchTech' },
  { id: 'prohibited_or_duplicate', label: 'Duplicate or prohibited listing' },
]

export function ReportListingButton({
  productId,
  productTitle,
  isAuthenticated,
}: {
  productId: string
  productTitle: string
  isAuthenticated: boolean
}) {
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState(REPORT_REASONS[0].id)
  const [details, setDetails] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [ticketNumber, setTicketNumber] = useState<string | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setSubmitting(true)
    const res = await reportSuspiciousListingAction({
      productId,
      reason,
      details,
    })
    setSubmitting(false)
    if (!res.ok) {
      setError(res.error || 'Could not submit report.')
      return
    }
    setTicketNumber(res.ticketNumber || 'LOGGED')
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true)
          setError(null)
        }}
        className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-400 hover:text-red-600 dark:hover:text-red-400 transition cursor-pointer"
      >
        <Flag className="w-3.5 h-3.5" />
        <span>Report Suspicious Listing</span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <Flag className="w-4 h-4 text-red-600" />
                  <span>Report Suspicious Listing</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                  {productTitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!isAuthenticated ? (
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-600 dark:text-slate-300 space-y-3">
                <p>Please sign in to submit a Trust &amp; Safety listing report.</p>
                <a
                  href={`/login?next=/products/${productId}`}
                  className="inline-block px-4 py-2 rounded-xl bg-blue-600 text-white font-bold text-xs"
                >
                  Sign In
                </a>
              </div>
            ) : ticketNumber ? (
              <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200 space-y-2">
                <p className="font-black flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  Report Received ({ticketNumber})
                </p>
                <p>
                  Our Trust &amp; Safety team has logged this report for review. Thank you for helping keep BenchTech Abuja accurate and safe.
                </p>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setOpen(false)}
                  className="mt-1 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl cursor-pointer"
                >
                  Done
                </Button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                {error && (
                  <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    What seems wrong with this listing?
                  </label>
                  <select
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-medium"
                  >
                    {REPORT_REASONS.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Details for Trust &amp; Safety Team
                  </label>
                  <textarea
                    required
                    rows={3}
                    value={details}
                    onChange={(e) => setDetails(e.target.value)}
                    placeholder="Explain what looks inaccurate, fake, or suspicious about the device, photos, or pricing..."
                    className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                  />
                </div>

                <div className="flex items-center justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setOpen(false)}
                    className="text-xs font-bold rounded-xl h-9 cursor-pointer"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={submitting}
                    className="bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-xl h-9 px-4 gap-1.5 cursor-pointer"
                  >
                    {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Submit Report</span>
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
