'use client'

import { useState, useTransition } from 'react'
import { submitOrderReviewAction } from './reviewActions'
import { Button } from '@/components/ui/button'
import { Star, CheckCircle2, MessageSquare, Loader2 } from 'lucide-react'

interface OrderReviewCardProps {
  orderId: string
  sellerName: string
  canSubmit: boolean
  initialReview: {
    rating: number
    comment: string
    createdAt: string
    sellerReply?: string | null
  } | null
}

const RATING_LABELS: Record<number, string> = {
  1: 'Poor',
  2: 'Fair',
  3: 'Good',
  4: 'Very Good',
  5: 'Excellent',
}

export function OrderReviewCard({
  orderId,
  sellerName,
  canSubmit,
  initialReview,
}: OrderReviewCardProps) {
  const [review, setReview] = useState(initialReview)
  const [rating, setRating] = useState<number>(5)
  const [hoverRating, setHoverRating] = useState<number>(0)
  const [comment, setComment] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  if (!review && !canSubmit) return null

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    if (comment.trim().length < 5) {
      setError('Please write a short comment (at least 5 characters).')
      return
    }

    startTransition(async () => {
      const res = await submitOrderReviewAction({
        orderId,
        rating,
        comment: comment.trim(),
      })

      if (res.error) {
        setError(res.error)
        return
      }

      if (res.review) {
        setReview({
          rating: res.review.rating,
          comment: res.review.comment,
          createdAt: res.review.createdAt,
          sellerReply: null,
        })
      }
    })
  }

  if (review) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
            <h2 className="text-sm font-black text-slate-900 dark:text-white">
              Verified Buyer Review
            </h2>
          </div>

          <div className="flex items-center gap-1">
            {[1, 2, 3, 4, 5].map((star) => (
              <Star
                key={star}
                className={`w-4 h-4 ${
                  star <= review.rating
                    ? 'text-amber-500 fill-amber-400'
                    : 'text-slate-300 dark:text-slate-700'
                }`}
              />
            ))}
            <span className="text-xs font-black text-slate-700 dark:text-slate-200 ml-1">
              {review.rating}/5
            </span>
          </div>
        </div>

        <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
          {review.comment}
        </p>

        {review.sellerReply && (
          <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 text-xs space-y-1">
            <span className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <MessageSquare className="w-3.5 h-3.5 text-blue-600" />
              Response from {sellerName}
            </span>
            <p className="text-slate-600 dark:text-slate-300">{review.sellerReply}</p>
          </div>
        )}
      </div>
    )
  }

  const activeStars = hoverRating || rating

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Star className="w-4 h-4 text-amber-500 fill-amber-400" />
            <span>Rate Your Purchase from {sellerName}</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Share how accurate the hardware specs and delivery experience were.
          </p>
        </div>
        <span className="text-xs font-bold text-amber-600 dark:text-amber-400">
          {activeStars}/5 • {RATING_LABELS[activeStars]}
        </span>
      </div>

      <div className="flex items-center gap-1.5">
        {[1, 2, 3, 4, 5].map((star) => (
          <button
            key={star}
            type="button"
            onClick={() => setRating(star)}
            onMouseEnter={() => setHoverRating(star)}
            onMouseLeave={() => setHoverRating(0)}
            aria-label={`Rate ${star} out of 5`}
            className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            <Star
              className={`w-6 h-6 transition ${
                star <= activeStars
                  ? 'text-amber-500 fill-amber-400'
                  : 'text-slate-300 dark:text-slate-700'
              }`}
            />
          </button>
        ))}
      </div>

      <textarea
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        rows={3}
        maxLength={800}
        placeholder="Did the item match the listed specs and condition? How was delivery?"
        className="w-full rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
      />

      {error && (
        <p className="text-xs font-semibold text-red-600 dark:text-red-400">{error}</p>
      )}

      <div className="flex items-center justify-between gap-3">
        <span className="text-[11px] text-slate-400">
          Verified purchase review • updates seller reputation
        </span>
        <Button
          type="submit"
          disabled={isPending}
          className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl h-10 px-4 cursor-pointer"
        >
          {isPending ? (
            <>
              <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
              Submitting...
            </>
          ) : (
            'Submit Verified Review'
          )}
        </Button>
      </div>
    </form>
  )
}
