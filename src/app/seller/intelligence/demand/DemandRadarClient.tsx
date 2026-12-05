'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  addDemandWatchlistAction,
  deleteDemandWatchlistAction,
  type DemandTrendItem,
  type DemandWatchItem,
} from '../actions'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Radar,
  TrendingUp,
  Bookmark,
  Trash2,
  Loader2,
  ShieldCheck,
  ArrowRight,
  Info,
} from 'lucide-react'

interface Props {
  trends: DemandTrendItem[]
  watchlist: DemandWatchItem[]
}

export function DemandRadarClient({ trends, watchlist }: Props) {
  const router = useRouter()
  const [filterCat, setFilterCat] = useState('All')
  const [label, setLabel] = useState('')
  const [category, setCategory] = useState(trends[0]?.category || 'Laptops')
  const [keyword, setKeyword] = useState('')
  const [alertTrigger, setAlertTrigger] =
    useState<DemandWatchItem['alertTrigger']>('interest_spike')
  const [frequency, setFrequency] = useState<DemandWatchItem['frequency']>('daily')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const categories = ['All', ...Array.from(new Set(trends.map((t) => t.category)))]
  const visibleTrends =
    filterCat === 'All'
      ? trends
      : trends.filter((t) => t.category === filterCat)

  const totals = trends.reduce(
    (acc, t) => ({
      views: acc.views + t.views,
      enquiries: acc.enquiries + t.enquiries,
      requests: acc.requests + t.requests,
      orders: acc.orders + t.orders,
    }),
    { views: 0, enquiries: 0, requests: 0, orders: 0 }
  )

  async function handleAddWatch(e: React.FormEvent) {
    e.preventDefault()
    if (!label.trim()) {
      setError('Enter a name for the demand opportunity to watch.')
      return
    }
    setSaving(true)
    setError(null)
    const res = await addDemandWatchlistAction({
      label,
      category,
      keyword,
      alertTrigger,
      frequency,
    })
    setSaving(false)
    if (res.error) {
      setError(res.error)
      return
    }
    setLabel('')
    setKeyword('')
    router.refresh()
  }

  return (
    <div className="space-y-6">
      {/* Privacy & Methodology Banner */}
      <div className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 flex items-start gap-2.5 text-xs text-emerald-950 dark:text-emerald-100">
        <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong>Privacy-Protected Marketplace Aggregates (28-day window):</strong> Signals combine anonymised product views, buyer enquiries, device requests, and completed orders. Individual buyer identities and private browsing histories are never exposed. High interest does not guarantee future sales — always check supplier cost and margin in Price Monitoring.
        </p>
      </div>

      {/* Buyer Intent Signal Funnel Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <span className="text-[10px] font-bold uppercase text-slate-400 block">
            Aggregated Views
          </span>
          <p className="text-xl font-black text-slate-900 dark:text-white mt-1">
            {totals.views.toLocaleString()}
          </p>
          <span className="text-[10px] text-slate-400">General interest signal</span>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <span className="text-[10px] font-bold uppercase text-slate-400 block">
            Direct Enquiries (28d)
          </span>
          <p className="text-xl font-black text-blue-600 dark:text-blue-400 mt-1">
            {totals.enquiries.toLocaleString()}
          </p>
          <span className="text-[10px] text-slate-400">High purchase consideration</span>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <span className="text-[10px] font-bold uppercase text-slate-400 block">
            Buying Requests (28d)
          </span>
          <p className="text-xl font-black text-purple-600 dark:text-purple-400 mt-1">
            {totals.requests.toLocaleString()}
          </p>
          <span className="text-[10px] text-slate-400">Direct purchase intent</span>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <span className="text-[10px] font-bold uppercase text-slate-400 block">
            Completed Orders (28d)
          </span>
          <p className="text-xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
            {totals.orders.toLocaleString()}
          </p>
          <span className="text-[10px] text-slate-400">Verified demand conversion</span>
        </div>
      </div>

      {/* Category Filter Pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setFilterCat(cat)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold shrink-0 transition cursor-pointer ${
              filterCat === cat
                ? 'bg-emerald-600 text-white'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Explainable Opportunity Scores & Trend Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-3">
          {visibleTrends.length > 0 ? (
            visibleTrends.map((t) => (
              <div
                key={t.key}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 space-y-4 text-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-black text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                        <TrendingUp className="w-4 h-4 text-emerald-600" />
                        {t.label}
                      </h3>
                      <Badge
                        className={`text-[10px] font-bold uppercase ${
                          t.confidence === 'high'
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                            : t.confidence === 'medium'
                            ? 'bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300'
                            : 'bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                        }`}
                      >
                        {t.confidence} confidence
                      </Badge>
                      {t.growthPercent !== null ? (
                        <Badge
                          className={`text-[10px] font-bold ${
                            t.growthPercent >= 0
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-red-50 text-red-700'
                          }`}
                        >
                          {t.growthPercent >= 0 ? '+' : ''}
                          {t.growthPercent}% vs prior 14d
                        </Badge>
                      ) : (
                        <span className="text-[10px] text-slate-400">
                          Sparse 14d baseline — collecting more signals
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1">
                      Supply: <strong>{t.comparableListings}</strong> active listing(s),{' '}
                      <strong>{t.availableUnits}</strong> unit(s) available
                      {t.medianPrice
                        ? ` • Median Price: ₦${t.medianPrice.toLocaleString()}`
                        : ''}
                    </p>
                  </div>

                  <div className="text-right">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">
                      Opportunity Score
                    </span>
                    <span className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
                      {t.opportunityScore}
                      <span className="text-xs text-slate-400">/100</span>
                    </span>
                  </div>
                </div>

                {/* Explainable Component Breakdown (Spec §3 Upgrade 3) */}
                <div className="grid grid-cols-3 gap-2">
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                    <span className="text-[10px] text-slate-400 block">Demand Volume</span>
                    <strong className="text-slate-900 dark:text-white">
                      {t.factorBreakdown.demandVolume}/40
                    </strong>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                    <span className="text-[10px] text-slate-400 block">Growth Momentum</span>
                    <strong className="text-slate-900 dark:text-white">
                      {t.factorBreakdown.growthMomentum}/30
                    </strong>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                    <span className="text-[10px] text-slate-400 block">Supply Gap</span>
                    <strong className="text-slate-900 dark:text-white">
                      {t.factorBreakdown.supplyGap}/30
                    </strong>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500">
                  <span>
                    Signals: {t.views} views • {t.enquiries} enquiries • {t.requests} requests •{' '}
                    {t.orders} orders
                  </span>
                  <Link
                    href="/seller/intelligence/pricing"
                    className="inline-flex items-center gap-1 font-bold text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    <span>Check Comparable Prices</span>
                    <ArrowRight className="w-3 h-3" />
                  </Link>
                </div>
              </div>
            ))
          ) : (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-10 text-center text-xs text-slate-400">
              <Radar className="w-7 h-7 mx-auto mb-2 opacity-50" />
              No category demand signals available yet.
            </div>
          )}
        </div>

        {/* Demand Opportunity Watchlist (4 cols) */}
        <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 space-y-4 text-xs">
          <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
            <Bookmark className="w-4 h-4 text-emerald-600" />
            <div>
              <h2 className="font-black text-sm">Demand Opportunity Watchlist</h2>
              <p className="text-[11px] text-slate-400">
                Follow specs, brands, or categories without notification overload.
              </p>
            </div>
          </div>

          {error && (
            <p className="text-xs text-red-600 font-semibold">{error}</p>
          )}

          <form onSubmit={handleAddWatch} className="space-y-3">
            <input
              type="text"
              required
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. RTX 4060 Laptops / Wi-Fi 7 Routers"
              className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-medium"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="h-9 px-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              >
                {categories
                  .filter((c) => c !== 'All')
                  .map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                <option value="All">All Categories</option>
              </select>
              <input
                type="text"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="Spec keyword (optional)"
                className="h-9 px-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <select
                value={alertTrigger}
                onChange={(e) =>
                  setAlertTrigger(e.target.value as DemandWatchItem['alertTrigger'])
                }
                className="h-9 px-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              >
                <option value="interest_spike">Rising interest</option>
                <option value="low_supply">Low competing supply</option>
                <option value="enquiries_up">Enquiries increasing</option>
              </select>
              <select
                value={frequency}
                onChange={(e) =>
                  setFrequency(e.target.value as DemandWatchItem['frequency'])
                }
                className="h-9 px-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              >
                <option value="daily">Daily digest</option>
                <option value="weekly">Weekly digest</option>
              </select>
            </div>

            <Button
              type="submit"
              disabled={saving}
              className="w-full h-10 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold gap-1.5 cursor-pointer"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Follow Opportunity</span>
            </Button>
          </form>

          <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            {watchlist.length > 0 ? (
              watchlist.map((w) => (
                <div
                  key={w.id}
                  className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 dark:text-white truncate">
                      {w.label}
                    </p>
                    <p className="text-[10px] text-slate-500 capitalize">
                      {w.category} • {w.alertTrigger.replace(/_/g, ' ')} • {w.frequency}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label="Remove watchlist item"
                    onClick={async () => {
                      await deleteDemandWatchlistAction(w.id)
                      router.refresh()
                    }}
                    className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            ) : (
              <p className="text-[11px] text-slate-400 text-center py-3 flex items-center justify-center gap-1">
                <Info className="w-3.5 h-3.5" /> No followed opportunities yet.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
