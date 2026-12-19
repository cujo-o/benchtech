'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Scale, Loader2, CheckCircle2, AlertCircle } from 'lucide-react'

export function DisputeAppealPanel({
  disputeId,
  alreadyAppealed,
}: {
  disputeId: string
  alreadyAppealed: boolean
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [submitted, setSubmitted] = useState(alreadyAppealed)

  if (submitted) {
    return (
      <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2">
        <CheckCircle2 className="w-4 h-4 text-amber-600 shrink-0" />
        <span>
          Your review/appeal request has been logged and escalated to senior BenchTech Arbitration.
        </span>
      </div>
    )
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      const res = await fetch('/api/disputes/appeal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ disputeId, reason }),
      })
      const data = await res.json()
      if (!res.ok || !data.ok) {
        setError(data.error || 'Could not submit appeal.')
      } else {
        setSubmitted(true)
        setOpen(false)
        router.refresh()
      }
    } catch {
      setError('Network error submitting appeal.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
      {!open ? (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-slate-500 dark:text-slate-400">
            Disagree with this outcome or have new supporting evidence?
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setOpen(true)}
            className="text-xs font-bold rounded-xl h-8 px-3 border-slate-200 dark:border-slate-700 gap-1.5 cursor-pointer"
          >
            <Scale className="w-3.5 h-3.5 text-blue-600" />
            <span>Request Review / Appeal</span>
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-3 text-xs">
          {error && (
            <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          <textarea
            required
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="State clearly what evidence or policy point should be reviewed by senior arbitration (within 7 days of decision)..."
            className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setOpen(false)}
              className="text-xs font-bold rounded-xl h-8 cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={loading || reason.trim().length < 15}
              className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl h-8 px-4 gap-1.5 cursor-pointer"
            >
              {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Submit Formal Appeal</span>
            </Button>
          </div>
        </form>
      )}
    </div>
  )
}
