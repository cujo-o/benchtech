'use client'

import { useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import {
  ArrowLeft,
  AlertTriangle,
  Upload,
  Loader2,
  ShieldAlert,
  X,
  CheckCircle2,
} from 'lucide-react'

const DISPUTE_REASONS = [
  { id: 'not_as_described', label: 'Item not as described (Specs / Battery mismatch)' },
  { id: 'item_damaged', label: 'Item arrived damaged or defective' },
  { id: 'wrong_item', label: 'Wrong item received' },
  { id: 'item_not_received', label: 'Item not received' },
  { id: 'missing_accessories', label: 'Missing accessories or contents' },
  { id: 'other', label: 'Other issue' },
]

export default function RaiseDisputePage() {
  const params = useParams<{ id: string }>()
  const orderId = String(params?.id || '')
  const router = useRouter()

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1)
  const [reason, setReason] = useState(DISPUTE_REASONS[0].id)
  const [description, setDescription] = useState('')
  const [remedy, setRemedy] = useState('full_refund')
  const [evidenceUrls, setEvidenceUrls] = useState<string[]>([])
  const [manualUrl, setManualUrl] = useState('')
  const [uploading, setUploading] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || [])
    if (files.length === 0) return

    setError(null)
    setUploading(true)
    try {
      const supabase = createClient()
      const uploaded: string[] = []

      for (const file of files.slice(0, 4)) {
        if (file.size > 6 * 1024 * 1024) {
          setError('Each photo must be smaller than 6MB.')
          continue
        }
        const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg'
        const path = `disputes/${orderId}/${Date.now()}-${Math.random()
          .toString(36)
          .slice(2, 7)}.${ext}`

        const { error: upErr } = await supabase.storage
          .from('products')
          .upload(path, file, { upsert: false })

        if (!upErr) {
          const { data: pub } = supabase.storage.from('products').getPublicUrl(path)
          if (pub?.publicUrl) uploaded.push(pub.publicUrl)
        }
      }

      if (uploaded.length === 0) {
        setError('Could not upload photo. You may paste a link or continue without a photo.')
      } else {
        setEvidenceUrls((prev) => [...prev, ...uploaded].slice(0, 6))
      }
    } catch {
      setError('Upload failed. Please try again.')
    } finally {
      setUploading(false)
      e.target.value = ''
    }
  }

  function addManualUrl() {
    const trimmed = manualUrl.trim()
    if (!trimmed) return
    try {
      const parsed = new URL(trimmed)
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        setError('Please enter a valid http(s) link.')
        return
      }
      setEvidenceUrls((prev) =>
        prev.includes(trimmed) ? prev : [...prev, trimmed].slice(0, 6)
      )
      setManualUrl('')
      setError(null)
    } catch {
      setError('Please enter a valid URL.')
    }
  }

  async function handleSubmit() {
    if (!orderId || loading) return
    setError(null)
    setLoading(true)
    try {
      const res = await fetch('/api/disputes/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId,
          reason,
          description: description.trim(),
          requestedRemedy: remedy,
          evidenceUrls,
        }),
      })

      const data = await res.json()
      if (res.ok && data.success) {
        router.push(`/orders/${orderId}?dispute=created`)
        router.refresh()
      } else {
        setError(data.error || 'Failed to submit dispute.')
        setLoading(false)
      }
    } catch {
      setError('Network error. Please try again.')
      setLoading(false)
    }
  }

  return (
    <div className="min-h-dvh bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-3.5 py-5 sm:p-6 lg:p-8">
      <div className="max-w-xl mx-auto space-y-5">
        <div className="flex items-center gap-3">
          <Link
            href={`/orders/${orderId}`}
            className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
            aria-label="Back to Order"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="text-lg sm:text-xl font-black flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-red-600 shrink-0" />
              <span>Report an Order Problem</span>
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Open a formal dispute within your buyer protection period.
            </p>
          </div>
        </div>

        {/* Stepper Header */}
        <div className="grid grid-cols-4 gap-1.5 text-center text-[11px] sm:text-xs font-bold text-slate-400">
          {[
            { num: 1, label: '1. Reason' },
            { num: 2, label: '2. Details' },
            { num: 3, label: '3. Evidence' },
            { num: 4, label: '4. Submit' },
          ].map((s) => (
            <div
              key={s.num}
              className={
                step >= s.num
                  ? 'text-blue-600 dark:text-blue-400 border-b-2 border-blue-600 pb-1.5'
                  : 'border-b-2 border-slate-200 dark:border-slate-800 pb-1.5'
              }
            >
              {s.label}
            </div>
          ))}
        </div>

        {error && (
          <div className="p-3.5 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs font-semibold text-red-700 dark:text-red-300 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-5">
          {step === 1 && (
            <div className="space-y-3">
              <h2 className="text-sm font-black">What is the issue with your order?</h2>
              <div className="space-y-2">
                {DISPUTE_REASONS.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setReason(r.id)}
                    className={`w-full text-left flex items-center gap-3 p-3.5 rounded-2xl border text-xs font-bold cursor-pointer transition ${
                      reason === r.id
                        ? 'border-2 border-blue-600 bg-blue-50/50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <span
                      className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                        reason === r.id ? 'border-blue-600' : 'border-slate-400'
                      }`}
                    >
                      {reason === r.id && (
                        <span className="w-2 h-2 rounded-full bg-blue-600" />
                      )}
                    </span>
                    <span>{r.label}</span>
                  </button>
                ))}
              </div>
              <Button
                type="button"
                onClick={() => setStep(2)}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs h-11 rounded-xl mt-2 cursor-pointer"
              >
                Next: Provide Details
              </Button>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <h2 className="text-sm font-black">Describe the discrepancy</h2>
              <textarea
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Explain specifically what is wrong (e.g. Battery health is 74% instead of 88%, screen crack, missing charger)..."
                className="w-full text-sm sm:text-xs p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block">
                  Requested Resolution
                </label>
                <select
                  value={remedy}
                  onChange={(e) => setRemedy(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm sm:text-xs font-bold text-slate-900 dark:text-white"
                >
                  <option value="full_refund">Full Refund (Return Item)</option>
                  <option value="partial_refund">Partial Refund (Keep Item)</option>
                  <option value="replacement">Vendor Replacement</option>
                </select>
              </div>

              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setStep(1)}
                  className="w-1/3 text-xs font-bold rounded-xl h-11 cursor-pointer"
                >
                  Back
                </Button>
                <Button
                  type="button"
                  disabled={description.trim().length < 10}
                  onClick={() => setStep(3)}
                  className="w-2/3 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl h-11 cursor-pointer"
                >
                  Next: Add Evidence
                </Button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div className="space-y-1">
                <h2 className="text-sm font-black">Upload Photo Evidence</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Attach clear photos of the device condition, defect, serial label, or packaging.
                </p>
              </div>

              <label className="flex flex-col items-center justify-center gap-2 p-6 rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 hover:border-blue-500 cursor-pointer transition text-center">
                {uploading ? (
                  <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
                ) : (
                  <Upload className="w-6 h-6 text-blue-600" />
                )}
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  {uploading ? 'Uploading photos...' : 'Tap to choose photos from camera or gallery'}
                </span>
                <span className="text-[11px] text-slate-400">
                  JPG, PNG, or WEBP up to 6MB (max 6 photos)
                </span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  disabled={uploading}
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>

              {evidenceUrls.length > 0 && (
                <div className="grid grid-cols-3 gap-2">
                  {evidenceUrls.map((url, idx) => (
                    <div
                      key={url}
                      className="relative aspect-square rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={url}
                        alt={`Evidence ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setEvidenceUrls((prev) => prev.filter((u) => u !== url))
                        }
                        aria-label="Remove photo"
                        className="absolute top-1 right-1 p-1 rounded-full bg-black/70 text-white"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex gap-2">
                <input
                  type="url"
                  value={manualUrl}
                  onChange={(e) => setManualUrl(e.target.value)}
                  placeholder="Or paste an image/video URL (optional)"
                  className="flex-1 h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={addManualUrl}
                  className="h-10 text-xs font-bold rounded-xl px-3 cursor-pointer"
                >
                  Add Link
                </Button>
              </div>

              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setStep(2)}
                  className="w-1/3 text-xs font-bold rounded-xl h-11 cursor-pointer"
                >
                  Back
                </Button>
                <Button
                  type="button"
                  onClick={() => setStep(4)}
                  className="w-2/3 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl h-11 cursor-pointer"
                >
                  Review &amp; Submit
                </Button>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 space-y-1.5">
                <p className="text-xs font-bold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>Dispute Submission Freezes Seller Payout</span>
                </p>
                <p className="text-[11px] text-amber-800 dark:text-amber-300 leading-relaxed">
                  Seller product funds remain on hold while our reviewers compare seller pre-dispatch evidence, delivery records, and your evidence. The seller has 48 hours to respond.
                </p>
              </div>

              <div className="text-xs space-y-2 border-t border-slate-100 dark:border-slate-800 pt-3">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Reason:</span>
                  <span className="font-bold capitalize text-right">
                    {reason.replace(/_/g, ' ')}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Requested Remedy:</span>
                  <span className="font-bold capitalize text-right">
                    {remedy.replace(/_/g, ' ')}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Attached Evidence:</span>
                  <span className="font-bold flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {evidenceUrls.length} file(s)
                  </span>
                </div>
              </div>

              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={loading}
                  onClick={() => setStep(3)}
                  className="w-1/3 text-xs font-bold rounded-xl h-11 cursor-pointer"
                >
                  Back
                </Button>
                <Button
                  type="button"
                  onClick={handleSubmit}
                  disabled={loading}
                  className="w-2/3 bg-red-600 hover:bg-red-700 text-white font-bold text-xs h-11 rounded-xl shadow-xs cursor-pointer gap-2"
                >
                  {loading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    'Confirm & Open Formal Dispute'
                  )}
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
