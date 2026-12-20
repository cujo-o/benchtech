'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  MessageSquarePlus,
  Star,
  Send,
  CheckCircle2,
  AlertTriangle,
  Loader2,
} from 'lucide-react'

const CATEGORIES = [
  { id: 'general', label: 'General' },
  { id: 'feature_idea', label: 'Feature Idea' },
  { id: 'bug_report', label: 'Bug Report' },
  { id: 'experience', label: 'Experience' },
] as const

export function DropFeedbackCard({
  source,
  defaultName = '',
  defaultEmail = '',
  isSignedIn = false,
}: {
  source: 'buyer_support' | 'seller_support'
  defaultName?: string
  defaultEmail?: string
  isSignedIn?: boolean
}) {
  const [category, setCategory] = useState<string>('general')
  const [rating, setRating] = useState<number>(0)
  const [message, setMessage] = useState('')
  const [senderName, setSenderName] = useState(defaultName)
  const [senderEmail, setSenderEmail] = useState(defaultEmail)
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    if (message.trim().length < 8) {
      setError('Please write a short message (at least 8 characters).')
      return
    }

    setSubmitting(true)
    try {
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source,
          category,
          rating: rating > 0 ? rating : null,
          message: message.trim(),
          senderName: senderName.trim(),
          senderEmail: senderEmail.trim(),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error || 'Could not submit feedback right now.')
        return
      }
      setSubmitted(true)
      setMessage('')
      setRating(0)
    } catch {
      setError('Network error while sending feedback. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section
      id="drop-feedback"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-blue-50 dark:bg-blue-950/70 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
            <MessageSquarePlus className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
              Drop Feedback
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Share a suggestion, report a bug, or tell us how to improve BenchTech. Sent directly to{' '}
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                admin@shopbenchtech.com
              </span>
              .
            </p>
          </div>
        </div>
      </div>

      {submitted ? (
        <div className="p-4 sm:p-5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-xs sm:text-sm font-black text-emerald-900 dark:text-emerald-200">
                Feedback sent — thank you!
              </p>
              <p className="text-xs text-emerald-700 dark:text-emerald-300/90 mt-0.5">
                Our team received your note at admin@shopbenchtech.com and will review it promptly.
              </p>
            </div>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setSubmitted(false)}
            className="text-xs font-bold rounded-xl h-9 border-emerald-300 dark:border-emerald-800 shrink-0 cursor-pointer"
          >
            Send Another
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-3.5">
          {error && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs font-semibold text-red-700 dark:text-red-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          {/* Category + Optional Rating Row */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {CATEGORIES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCategory(c.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    category === c.id
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-blue-400'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1">
              <span className="text-[11px] font-semibold text-slate-400 mr-1">
                Rate (optional):
              </span>
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(rating === star ? 0 : star)}
                  aria-label={`Rate ${star} out of 5`}
                  className="p-0.5 cursor-pointer transition hover:scale-110"
                >
                  <Star
                    className={`w-4 h-4 ${
                      star <= rating
                        ? 'fill-amber-400 text-amber-400'
                        : 'text-slate-300 dark:text-slate-600'
                    }`}
                  />
                </button>
              ))}
            </div>
          </div>

          {!isSignedIn && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={senderName}
                onChange={(e) => setSenderName(e.target.value)}
                placeholder="Your name (optional)"
                className="w-full h-9.5 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <input
                type="email"
                value={senderEmail}
                onChange={(e) => setSenderEmail(e.target.value)}
                placeholder="Your email if you want a reply (optional)"
                className="w-full h-9.5 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          )}

          <textarea
            rows={3}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            maxLength={2000}
            placeholder={
              source === 'seller_support'
                ? 'Tell us what would make managing your store, listings, or payouts better...'
                : 'Tell us what you loved, what felt slow, or any feature you would like to see...'
            }
            className="w-full p-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-y"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-slate-400">
              {isSignedIn && defaultEmail
                ? `Sending as ${defaultName || 'Account'} (${defaultEmail})`
                : `${message.length}/2000 characters`}
            </span>
            <Button
              type="submit"
              disabled={submitting || message.trim().length < 8}
              className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl h-9.5 px-5 gap-1.5 cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Sending...</span>
                </>
              ) : (
                <>
                  <Send className="w-3.5 h-3.5" />
                  <span>Send Feedback</span>
                </>
              )}
            </Button>
          </div>
        </form>
      )}
    </section>
  )
}
