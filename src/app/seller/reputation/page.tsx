import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import {
  computeSellerReputation,
  SELLER_TIER_DEFINITIONS,
} from '@/lib/reputation/engine'
import { SellerReputationBar } from '@/components/reputation/SellerReputationBar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Award,
  CheckCircle2,
  AlertTriangle,
  TrendingUp,
  Star,
  ShieldCheck,
  Clock,
  Info,
  ArrowRight,
  History,
} from 'lucide-react'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Seller Reputation & Trust Tier | BenchTech Seller Hub',
}

export default async function SellerReputationDashboardPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login?next=/seller/reputation')
  }

  const rep = await computeSellerReputation(user.id)

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Award className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" />
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900 dark:text-white">
              Reputation &amp; Seller Trust Tier
            </h1>
            <Badge className="bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300 border border-blue-200 dark:border-blue-800 text-[10px] font-black">
              {rep.tierDef.fullLabel}
            </Badge>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Track your live performance metrics, verified buyer feedback, and earned settlement tier (T1, T2, or T3).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link href="/seller/reviews">
            <Button
              size="sm"
              variant="outline"
              className="text-xs font-bold rounded-xl h-9 px-3.5 border-slate-200 dark:border-slate-700 gap-1.5 cursor-pointer"
            >
              <Star className="w-3.5 h-3.5 text-amber-500" />
              <span>Buyer Reviews</span>
            </Button>
          </Link>
          <Link href={`/sellers/${user.id}`} target="_blank">
            <Button
              size="sm"
              className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl h-9 px-3.5 gap-1.5 cursor-pointer"
            >
              <span>Public Storefront</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Button>
          </Link>
        </div>
      </div>

      {/* Main Score & Active Settlement Arrangement */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-black text-slate-900 dark:text-white">
              Live Marketplace Reputation
            </h2>
            <span className="text-[11px] font-bold text-slate-400">
              {rep.completedOrders} completed {rep.completedOrders === 1 ? 'order' : 'orders'}
            </span>
          </div>

          <SellerReputationBar
            score={rep.score}
            tier={rep.tier}
            tierLabel={rep.tierDef.fullLabel}
            completedOrders={rep.completedOrders}
            hasSufficientHistory={rep.hasSufficientHistory}
            averageRating={rep.averageRating}
            verifiedReviewCount={rep.verifiedReviewCount}
            productAccuracyPercent={rep.productAccuracyPercent}
            fulfilmentRatePercent={rep.fulfilmentRatePercent}
          />

          <div className="p-4 rounded-2xl bg-blue-50/60 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-900/60 text-xs space-y-1">
            <p className="font-black text-blue-900 dark:text-blue-200">
              Your Active Settlement Rule ({rep.tierDef.fullLabel})
            </p>
            <p className="text-blue-800 dark:text-blue-300 leading-relaxed">
              {rep.tierDef.settlementSummary}
            </p>
          </div>
        </div>

        {/* Official T1 / T2 / T3 Settlement Tiers */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs space-y-3">
          <h2 className="text-sm font-black text-slate-900 dark:text-white">
            Official Seller Settlement Tiers
          </h2>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            BenchTech uses strictly three performance tiers (T1, T2, and T3). Subscriptions, ad spend, and registration age never grant higher tiers.
          </p>

          <div className="space-y-2.5 text-xs">
            {(['T1', 'T2', 'T3'] as const).map((key) => {
              const def = SELLER_TIER_DEFINITIONS[key]
              const isCurrent = rep.tier === key
              return (
                <div
                  key={key}
                  className={`p-3 rounded-2xl border ${
                    isCurrent
                      ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-950/30'
                      : 'border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-black text-slate-900 dark:text-white">
                      {def.fullLabel}
                    </span>
                    {isCurrent && (
                      <Badge className="bg-blue-600 text-white text-[9px] font-black">
                        Current Tier
                      </Badge>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1">
                    {def.settlementSummary}
                  </p>
                </div>
              )
            })}
          </div>
        </div>
      </div>

      {/* 7 Reputation Calculation Pillars */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-black text-slate-900 dark:text-white">
              7 Performance Factors Behind Your Score
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Every pillar is measured from real marketplace records. Merely receiving a buyer complaint never automatically penalizes your score—only confirmed seller-fault outcomes count.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {rep.pillars.map((pillar) => (
            <div
              key={pillar.key}
              className="p-4 rounded-2xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 space-y-2"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-black text-slate-900 dark:text-white">
                  {pillar.label}{' '}
                  <span className="text-[10px] font-semibold text-slate-400">
                    ({pillar.weightPercent}% weight)
                  </span>
                </span>
                <span className="font-black text-blue-600 dark:text-blue-400">
                  {pillar.score}/100
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    pillar.score >= 90
                      ? 'bg-emerald-500'
                      : pillar.score >= 80
                      ? 'bg-blue-600'
                      : pillar.score >= 65
                      ? 'bg-amber-500'
                      : 'bg-rose-500'
                  }`}
                  style={{ width: `${pillar.score}%` }}
                />
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {pillar.summary}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Progress Towards Next Tier */}
      {rep.nextTier && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                <TrendingUp className="w-4 h-4 text-blue-600" />
                <span>Progress Towards {rep.nextTier.fullLabel}</span>
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Unlock: {rep.nextTier.settlementSummary}
              </p>
            </div>
            <Badge variant="outline" className="text-[10px] font-bold">
              {rep.nextTierProgress.filter((m) => m.met).length} of{' '}
              {rep.nextTierProgress.length} Criteria Met
            </Badge>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            {rep.nextTierProgress.map((item) => (
              <div
                key={item.label}
                className="p-3.5 rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-700 dark:text-slate-200">
                    {item.label}
                  </span>
                  {item.met ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                  ) : (
                    <Clock className="w-4 h-4 text-amber-500 shrink-0" />
                  )}
                </div>
                <div className="flex items-baseline justify-between text-[11px]">
                  <span className="font-black text-slate-900 dark:text-white">
                    {item.currentDisplay}
                  </span>
                  <span className="text-slate-400">Target: {item.targetDisplay}</span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      item.met ? 'bg-emerald-500' : 'bg-blue-600'
                    }`}
                    style={{ width: `${item.progressPercent}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Positive vs Negative Indicators & Improvement Areas */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4">
          <h2 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Performance Indicators</span>
          </h2>

          {rep.positiveIndicators.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[10px] font-black uppercase tracking-wider text-emerald-600">
                Strengths
              </p>
              <ul className="space-y-1.5">
                {rep.positiveIndicators.map((item, i) => (
                  <li
                    key={i}
                    className="flex items-start gap-2 text-slate-700 dark:text-slate-300"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {rep.negativeIndicators.length > 0 && (
            <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
              <p className="text-[10px] font-black uppercase tracking-wider text-rose-600">
                Issues Affecting Tier Eligibility
              </p>
              <ul className="space-y-1.5">
                {rep.negativeIndicators.map((item, i) => (
                  <li
                    key={i}
                    className="flex items-start gap-2 text-slate-700 dark:text-slate-300"
                  >
                    <AlertTriangle className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4">
          <h2 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-1.5">
            <Info className="w-4 h-4 text-blue-600" />
            <span>Recommended Actions to Improve</span>
          </h2>

          {rep.improvementAreas.length > 0 ? (
            <ul className="space-y-2.5">
              {rep.improvementAreas.map((tip, i) => (
                <li
                  key={i}
                  className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 text-slate-700 dark:text-slate-300 leading-relaxed"
                >
                  {tip}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-slate-500 dark:text-slate-400">
              Your performance metrics are in strong standing. Maintain accurate listings, 24-hour dispatch speed, and clear pre-dispatch photos to retain your tier.
            </p>
          )}
        </div>
      </div>

      {/* Verified Reviews & Tier History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-1.5">
              <Star className="w-4 h-4 text-amber-500 fill-amber-400" />
              <span>Recent Verified Buyer Reviews</span>
            </h2>
            <Link
              href="/seller/reviews"
              className="text-blue-600 dark:text-blue-400 font-bold hover:underline"
            >
              Manage All
            </Link>
          </div>

          {rep.verifiedReviews.length > 0 ? (
            <div className="space-y-3">
              {rep.verifiedReviews.slice(0, 4).map((rev) => (
                <div
                  key={rev.orderId}
                  className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900 dark:text-white truncate">
                      {rev.buyerName} &bull; {rev.productTitle}
                    </span>
                    <span className="font-black text-amber-600 dark:text-amber-400 shrink-0">
                      {rev.rating}/5 ★
                    </span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                    {rev.comment}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-slate-400 py-4 text-center">
              No verified buyer reviews recorded yet. Reviews appear automatically after buyers rate delivered orders.
            </p>
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4">
          <h2 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-1.5">
            <History className="w-4 h-4 text-blue-600" />
            <span>Tier &amp; Evaluation History</span>
          </h2>
          <div className="space-y-2.5">
            {rep.tierHistory.slice(0, 6).map((h, idx) => (
              <div
                key={idx}
                className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-900 dark:text-white">
                    {h.event}
                  </span>
                  <span className="text-[10px] text-slate-400">
                    {new Date(h.date).toLocaleDateString('en-NG')}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {h.detail}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
