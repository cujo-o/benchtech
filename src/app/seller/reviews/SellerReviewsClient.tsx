'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { replyToSellerReviewAction } from '@/app/seller/proActions'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Star, MessageSquare, Send, Loader2 } from 'lucide-react'

export interface SellerReviewRow {
  id: string
  orderNumber: string
  productTitle: string
  buyerName: string
  rating: number
  comment: string
  createdAt: string
  sellerReply?: string | null
}

export function SellerReviewsClient({ reviews }: { reviews: SellerReviewRow[] }) {
  const router = useRouter()
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const avgRating =
    reviews.length > 0
      ? (
          reviews.reduce((s, r) => s + r.rating, 0) / reviews.length
        ).toFixed(1)
      : '—'

  async function handleReply(reviewId: string) {
    const text = (drafts[reviewId] || '').trim()
    if (!text) return
    setBusyId(reviewId)
    setError(null)
    const res = await replyToSellerReviewAction({
      reviewKey: reviewId,
      replyText: text,
    })
    setBusyId(null)
    if (res.error) {
      setError(res.error)
      return
    }
    setDrafts((prev) => ({ ...prev, [reviewId]: '' }))
    router.refresh()
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <span className="text-[10px] font-bold uppercase text-slate-400 block">
            Average Rating
          </span>
          <p className="text-2xl font-black text-amber-500 mt-1 flex items-center gap-1">
            <Star className="w-5 h-5 fill-amber-400 text-amber-400" />
            {avgRating}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <span className="text-[10px] font-bold uppercase text-slate-400 block">
            Verified Order Feedback
          </span>
          <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">
            {reviews.length}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 col-span-2 sm:col-span-1">
          <span className="text-[10px] font-bold uppercase text-slate-400 block">
            Replied
          </span>
          <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
            {reviews.filter((r) => Boolean(r.sellerReply)).length}
          </p>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 font-semibold">
          {error}
        </div>
      )}

      {reviews.length > 0 ? (
        <div className="space-y-3">
          {reviews.map((rev) => (
            <div
              key={rev.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 space-y-3 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-black text-sm text-slate-900 dark:text-white">
                    {rev.productTitle}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {rev.buyerName} • Order #{rev.orderNumber} •{' '}
                    {new Date(rev.createdAt).toLocaleDateString('en-NG')}
                  </p>
                </div>
                <Badge className="bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300 font-black text-xs">
                  {'★'.repeat(rev.rating)} ({rev.rating}/5)
                </Badge>
              </div>

              <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                {rev.comment}
              </p>

              {rev.sellerReply ? (
                <div className="p-3 rounded-2xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/70 dark:border-blue-900 space-y-1">
                  <span className="text-[10px] font-black uppercase text-blue-600 dark:text-blue-400 block">
                    Your Public Reply
                  </span>
                  <p className="text-slate-800 dark:text-slate-200">{rev.sellerReply}</p>
                </div>
              ) : (
                <div className="flex gap-2 pt-1">
                  <input
                    type="text"
                    value={drafts[rev.id] || ''}
                    onChange={(e) =>
                      setDrafts((prev) => ({ ...prev, [rev.id]: e.target.value }))
                    }
                    placeholder="Write a helpful public response to this buyer..."
                    className="flex-1 h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                  <Button
                    type="button"
                    disabled={busyId === rev.id || !(drafts[rev.id] || '').trim()}
                    onClick={() => handleReply(rev.id)}
                    className="bg-blue-600 hover:bg-blue-700 text-white h-10 px-4 rounded-xl text-xs font-bold gap-1.5 cursor-pointer"
                  >
                    {busyId === rev.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Send className="w-3.5 h-3.5" />
                    )}
                    <span>Reply</span>
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-12 text-center space-y-2">
          <MessageSquare className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
          <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
            No verified buyer reviews yet
          </p>
          <p className="text-xs text-slate-400">
            Completed hardware orders with verified delivery can submit ratings and feedback here.
          </p>
        </div>
      )}
    </div>
  )
}
