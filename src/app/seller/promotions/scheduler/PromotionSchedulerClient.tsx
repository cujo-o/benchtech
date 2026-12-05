'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  createScheduledPromotionAction,
  cancelScheduledPromotionAction,
  type ScheduledPromotion,
} from '@/app/seller/proActions'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  CalendarClock,
  Tag,
  Package,
  Loader2,
  XCircle,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react'

interface SimpleProduct {
  id: string
  title: string
  price: number
}

interface Props {
  promotions: ScheduledPromotion[]
  products: SimpleProduct[]
}

export function PromotionSchedulerClient({ promotions, products }: Props) {
  const router = useRouter()
  const nowLocal = new Date(Date.now() + 10 * 60000).toISOString().slice(0, 16)
  const weekLaterLocal = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 16)

  const [title, setTitle] = useState('')
  const [type, setType] = useState<ScheduledPromotion['type']>('promo_code')
  const [promoCode, setPromoCode] = useState('')
  const [discountType, setDiscountType] = useState<'percentage' | 'fixed'>('percentage')
  const [discountValue, setDiscountValue] = useState(10)
  const [bundlePrice, setBundlePrice] = useState('')
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([])
  const [startAt, setStartAt] = useState(nowLocal)
  const [endAt, setEndAt] = useState(weekLaterLocal)
  const [maxUses, setMaxUses] = useState('')
  const [minOrderAmount, setMinOrderAmount] = useState('')

  const [filterStatus, setFilterStatus] = useState<string>('all')
  const [submitting, setSubmitting] = useState(false)
  const [feedback, setFeedback] = useState<{
    type: 'error' | 'success'
    message: string
  } | null>(null)

  function toggleProduct(id: string) {
    setSelectedProductIds((prev) =>
      prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]
    )
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSubmitting(true)
    setFeedback(null)

    const res = await createScheduledPromotionAction({
      title,
      type,
      promoCode: type === 'promo_code' ? promoCode : undefined,
      discountType,
      discountValue,
      bundlePrice: type === 'bundle' && bundlePrice ? Number(bundlePrice) : null,
      productIds: selectedProductIds,
      startAt: new Date(startAt).toISOString(),
      endAt: new Date(endAt).toISOString(),
      maxUses: maxUses ? Number(maxUses) : null,
      minOrderAmount: minOrderAmount ? Number(minOrderAmount) : 0,
    })

    setSubmitting(false)
    if (res.error) {
      setFeedback({ type: 'error', message: res.error })
      return
    }
    setTitle('')
    setPromoCode('')
    setSelectedProductIds([])
    setFeedback({
      type: 'success',
      message:
        type === 'promo_code'
          ? 'Promo code scheduled and integrated live with buyer checkout!'
          : 'Promotion scheduled — activates and expires automatically at your chosen window.',
    })
    router.refresh()
  }

  const visiblePromos =
    filterStatus === 'all'
      ? promotions
      : promotions.filter((p) => p.status === filterStatus)

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          className={`p-3.5 rounded-2xl border text-xs font-semibold flex items-center gap-2 ${
            feedback.type === 'error'
              ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-700 dark:text-red-300'
              : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200'
          }`}
        >
          {feedback.type === 'error' ? (
            <AlertCircle className="w-4 h-4 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start text-xs">
        {/* Create Campaign Form (5 cols) */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 space-y-3.5"
        >
          <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
            <Tag className="w-4 h-4 text-blue-600" />
            <div>
              <h2 className="font-black text-sm">Schedule New Promotion</h2>
              <p className="text-[11px] text-slate-400">
                Includes automatic conflict detection and live checkout promo-code support.
              </p>
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
              Campaign Title
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Abuja Back-to-Campus Laptop Sale"
              className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                Campaign Type
              </label>
              <select
                value={type}
                onChange={(e) =>
                  setType(e.target.value as ScheduledPromotion['type'])
                }
                className="w-full h-10 px-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold"
              >
                <option value="promo_code">Promo Code (Checkout)</option>
                <option value="limited_time">Limited-Time Offer</option>
                <option value="bundle">Product Bundle Deal</option>
                <option value="seasonal">Seasonal Campaign</option>
              </select>
            </div>

            {type === 'promo_code' ? (
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Promo Code
                </label>
                <input
                  type="text"
                  required
                  value={promoCode}
                  onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                  placeholder="e.g. TECH10"
                  className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono font-bold uppercase"
                />
              </div>
            ) : type === 'bundle' ? (
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Bundle Price (₦)
                </label>
                <input
                  type="number"
                  min={1000}
                  required
                  value={bundlePrice}
                  onChange={(e) => setBundlePrice(e.target.value)}
                  placeholder="e.g. 650000"
                  className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>
            ) : (
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Min Order (₦)
                </label>
                <input
                  type="number"
                  min={0}
                  value={minOrderAmount}
                  onChange={(e) => setMinOrderAmount(e.target.value)}
                  placeholder="0 (optional)"
                  className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>
            )}
          </div>

          {type !== 'bundle' && (
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Discount Mode
                </label>
                <select
                  value={discountType}
                  onChange={(e) =>
                    setDiscountType(e.target.value as 'percentage' | 'fixed')
                  }
                  className="w-full h-10 px-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                >
                  <option value="percentage">Percentage (%)</option>
                  <option value="fixed">Fixed Amount (₦)</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Discount Value
                </label>
                <input
                  type="number"
                  min={1}
                  max={discountType === 'percentage' ? 75 : 5000000}
                  required
                  value={discountValue}
                  onChange={(e) => setDiscountValue(Number(e.target.value))}
                  className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                Start Date &amp; Time
              </label>
              <input
                type="datetime-local"
                required
                value={startAt}
                onChange={(e) => setStartAt(e.target.value)}
                className="w-full h-10 px-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                End Date &amp; Time
              </label>
              <input
                type="datetime-local"
                required
                value={endAt}
                onChange={(e) => setEndAt(e.target.value)}
                className="w-full h-10 px-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                Usage Limit (Optional)
              </label>
              <input
                type="number"
                min={1}
                value={maxUses}
                onChange={(e) => setMaxUses(e.target.value)}
                placeholder="Unlimited"
                className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                Min Cart Spend (₦)
              </label>
              <input
                type="number"
                min={0}
                value={minOrderAmount}
                onChange={(e) => setMinOrderAmount(e.target.value)}
                placeholder="0"
                className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              />
            </div>
          </div>

          {products.length > 0 && (
            <div className="space-y-1.5">
              <span className="font-bold text-slate-700 dark:text-slate-300 block">
                Eligible Listings ({selectedProductIds.length === 0 ? 'All Store Items' : `${selectedProductIds.length} Selected`})
              </span>
              <div className="max-h-36 overflow-y-auto space-y-1 pr-1">
                {products.map((p) => (
                  <label
                    key={p.id}
                    className="flex items-center gap-2 p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={selectedProductIds.includes(p.id)}
                      onChange={() => toggleProduct(p.id)}
                    />
                    <span className="truncate flex-1">{p.title}</span>
                    <span className="font-bold text-slate-500">
                      ₦{p.price.toLocaleString()}
                    </span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <Button
            type="submit"
            disabled={submitting}
            className="w-full h-10 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-xs gap-1.5 cursor-pointer"
          >
            {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>Publish Scheduled Campaign</span>
          </Button>
        </form>

        {/* Promotion Calendar & Campaign Manager (7 cols) */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-purple-600" />
              <h2 className="font-black text-sm">
                Promotion Calendar &amp; Rules ({promotions.length})
              </h2>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto">
              {['all', 'active', 'scheduled', 'completed', 'cancelled'].map(
                (st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setFilterStatus(st)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold capitalize cursor-pointer ${
                      filterStatus === st
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {st}
                  </button>
                )
              )}
            </div>
          </div>

          {visiblePromos.length > 0 ? (
            <div className="space-y-3">
              {visiblePromos.map((promo) => (
                <div
                  key={promo.id}
                  className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800 space-y-2.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-black text-sm text-slate-900 dark:text-white">
                          {promo.title}
                        </h3>
                        {promo.promoCode && (
                          <Badge className="font-mono bg-blue-600 text-white text-[10px] font-black">
                            CODE: {promo.promoCode}
                          </Badge>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 capitalize mt-0.5">
                        {promo.type.replace(/_/g, ' ')} •{' '}
                        {promo.type === 'bundle' && promo.bundlePrice
                          ? `Bundle: ₦${promo.bundlePrice.toLocaleString()}`
                          : promo.discountType === 'percentage'
                          ? `${promo.discountValue}% OFF`
                          : `₦${promo.discountValue.toLocaleString()} OFF`}
                      </p>
                    </div>
                    <Badge
                      className={`text-[10px] uppercase font-bold ${
                        promo.status === 'active'
                          ? 'bg-emerald-50 text-emerald-700'
                          : promo.status === 'scheduled'
                          ? 'bg-blue-50 text-blue-700'
                          : promo.status === 'cancelled'
                          ? 'bg-red-50 text-red-700'
                          : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {promo.status}
                    </Badge>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                    <span>
                      Window: {new Date(promo.startAt).toLocaleString('en-NG')} →{' '}
                      {new Date(promo.endAt).toLocaleString('en-NG')}
                    </span>
                    <span className="flex items-center gap-1">
                      <Package className="w-3 h-3" />
                      {promo.productIds.length === 0
                        ? 'All Store Products'
                        : `${promo.productIds.length} Product(s)`}
                    </span>
                  </div>

                  {(promo.status === 'active' || promo.status === 'scheduled') && (
                    <div className="flex justify-end pt-1">
                      <Button
                        type="button"
                        size="xs"
                        variant="outline"
                        onClick={async () => {
                          await cancelScheduledPromotionAction(promo.id)
                          router.refresh()
                        }}
                        className="border-red-300 text-red-600 text-[11px] rounded-lg gap-1 cursor-pointer"
                      >
                        <XCircle className="w-3 h-3" /> Cancel Campaign
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-center text-slate-400 py-8">
              No promotions in this status. Schedule a promo code, bundle, or limited-time sale to appear on Deals and Checkout.
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
