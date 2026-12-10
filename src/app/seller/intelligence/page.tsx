import Link from 'next/link'
import { getSellerIntelligenceSnapshot } from './actions'
import { IntelligenceNav } from '@/components/seller/IntelligenceNav'
import { ProGate } from '@/components/seller/ProGate'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Compass,
  DollarSign,
  Radar,
  CheckSquare,
  ArrowRight,
  Info,
  AlertCircle,
  Lock,
} from 'lucide-react'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Seller Intelligence Centre | BenchTech',
}

export default async function SellerIntelligenceOverviewPage() {
  const data = await getSellerIntelligenceSnapshot()

  const totalListings = data.myProducts.length
  const avgQualityScore =
    totalListings > 0
      ? Math.round(
          data.myProducts.reduce(
            (sum, p) => sum + (data.qualityByProduct[p.id]?.score || 0),
            0
          ) / totalListings
        )
      : 0

  const aboveMedianCount = data.myProducts.filter(
    (p) => data.comparablesByProduct[p.id]?.position === 'above_median'
  ).length

  const topTrend = data.demandTrends[0]

  return (
    <ProGate
      profile={data.profile}
      requiredTier="pro"
      featureTitle="Seller Intelligence Centre"
      featureDescription="Access equivalent price monitoring, profit & margin calculators, buyer demand radar, and listing quality optimisers."
    >
      <div className="space-y-6">
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Compass className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900 dark:text-white">
                Seller Intelligence Centre
              </h1>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Connected pricing, buyer demand, and listing quality insights for{' '}
              <strong>{data.businessName}</strong>. Advisory only — nothing changes without your explicit approval.
            </p>
          </div>
          <Badge className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[10px] font-bold">
            Updated {new Date(data.generatedAt).toLocaleTimeString('en-NG')}
          </Badge>
        </div>

        <IntelligenceNav />
      </div>

      {/* 3 Independent Module Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Link
          href="/seller/intelligence/pricing"
          className="group bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-700 rounded-3xl p-5 shadow-xs transition space-y-3"
        >
          <div className="flex items-center justify-between">
            <div className="p-2.5 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400">
              <DollarSign className="w-5 h-5" />
            </div>
            <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-blue-600 transition" />
          </div>
          <div>
            <h2 className="font-black text-sm text-slate-900 dark:text-white">
              Product Price Monitoring
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
              Equivalent condition comparisons, competitor stock signals, profit &amp; margin calculator, scenario simulator, and alerts.
            </p>
          </div>
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
            <span className="text-slate-500">Above market median</span>
            <strong className="text-slate-900 dark:text-white">
              {aboveMedianCount} listing{aboveMedianCount === 1 ? '' : 's'}
            </strong>
          </div>
        </Link>

        <Link
          href="/seller/intelligence/demand"
          className="group bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-emerald-400 dark:hover:border-emerald-700 rounded-3xl p-5 shadow-xs transition space-y-3"
        >
          <div className="flex items-center justify-between">
            <div className="p-2.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400">
              <Radar className="w-5 h-5" />
            </div>
            <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-600 transition" />
          </div>
          <div>
            <h2 className="font-black text-sm text-slate-900 dark:text-white">
              Buyer Demand Radar
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
              Privacy-protected buyer intent signals, emerging trends, explainable opportunity scores, and demand watchlists.
            </p>
          </div>
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
            <span className="text-slate-500">Top category signal</span>
            <strong className="text-slate-900 dark:text-white truncate max-w-[140px]">
              {topTrend ? topTrend.label : 'Collecting data'}
            </strong>
          </div>
        </Link>

        <Link
          href="/seller/intelligence/listings"
          className="group bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-purple-400 dark:hover:border-purple-700 rounded-3xl p-5 shadow-xs transition space-y-3"
        >
          <div className="flex items-center justify-between">
            <div className="p-2.5 rounded-2xl bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400">
              <CheckSquare className="w-5 h-5" />
            </div>
            <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-purple-600 transition" />
          </div>
          <div>
            <h2 className="font-black text-sm text-slate-900 dark:text-white">
              Listing &amp; Conversion Optimiser
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
              Category completeness checks, image quality review, funnel diagnosis, seller-approved edits, and A/B tests.
            </p>
          </div>
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
            <span className="text-slate-500">Avg. completeness</span>
            <strong className="text-slate-900 dark:text-white">
              {totalListings > 0 ? `${avgQualityScore}/100` : 'No listings yet'}
            </strong>
          </div>
        </Link>
      </div>

      {/* Unified Recommended Actions (Pro Max Exclusive) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-black text-base text-slate-900 dark:text-white">
                Cross-Module Prioritized Recommendations
              </h2>
              <Badge className="bg-purple-600 text-white text-[9px] font-black uppercase">
                Pro Max
              </Badge>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Combined evidence-backed suggestions across pricing, demand, and listing quality.
            </p>
          </div>
          {data.isProMax && (
            <Badge className="bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300 text-[10px] font-bold">
              {data.recommendations.length} Advisory Item
              {data.recommendations.length === 1 ? '' : 's'}
            </Badge>
          )}
        </div>

        {!data.isProMax ? (
          <div className="p-6 rounded-2xl bg-purple-50/50 dark:bg-purple-950/20 border border-purple-200/80 dark:border-purple-900/60 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-purple-100 dark:bg-purple-950 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
                <Lock className="w-4 h-4" />
              </div>
              <div className="space-y-1">
                <p className="font-black text-sm text-slate-900 dark:text-white">
                  Unlock Cross-Module Recommendations with Seller Pro Max
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  Upgrade to Pro Max (₦12,000/mo) for unified cross-module advisories, Pricing Scenario Simulator, Controlled A/B Testing, Bulk Optimiser, Multi-Branch Stores, Team RBAC, and 75 gifted listings.
                </p>
              </div>
            </div>
            <Link href="/seller/subscription" className="shrink-0">
              <Button className="bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold rounded-xl h-10 px-5 cursor-pointer">
                Upgrade to Pro Max &rarr;
              </Button>
            </Link>
          </div>
        ) : data.recommendations.length > 0 ? (
          <div className="space-y-3">
            {data.recommendations.map((rec) => (
              <div
                key={rec.id}
                className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge
                      className={`text-[10px] font-bold uppercase ${
                        rec.priority === 'high'
                          ? 'bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                          : 'bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300'
                      }`}
                    >
                      {rec.priority} priority
                    </Badge>
                    <Badge className="text-[10px] capitalize bg-slate-200/70 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
                      {rec.module}
                    </Badge>
                    <span className="text-[10px] text-slate-400 font-semibold">
                      Confidence: <strong className="capitalize">{rec.confidence}</strong> • Sample: {rec.sampleSize}
                    </span>
                  </div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                    {rec.title}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {rec.explanation}
                  </p>
                  <p className="text-[11px] text-slate-400">{rec.evidence}</p>
                </div>

                <Link
                  href={rec.actionHref}
                  className="inline-flex items-center justify-center gap-1.5 px-4 h-10 rounded-xl bg-slate-950 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 text-white text-xs font-bold shrink-0 transition"
                >
                  <span>{rec.actionLabel}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-8 rounded-2xl bg-slate-50 dark:bg-slate-800/40 text-center space-y-2">
            <AlertCircle className="w-6 h-6 text-slate-400 mx-auto" />
            <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
              No urgent actions flagged right now
            </p>
            <p className="text-xs text-slate-500">
              Add products or inspect individual modules above to configure your cost models, watchlists, and price alerts.
            </p>
          </div>
        )}

        {/* Safeguard Notice */}
        <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 flex items-start gap-2.5 text-[11px] text-slate-500 dark:text-slate-400">
          <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
          <p>
            Safeguards active: Equivalent condition matching only (Brand New is never compared against Used), aggregated privacy-protected demand signals, and no automatic live price or listing modifications.
          </p>
        </div>
      </div>
      </div>
    </ProGate>
  )
}
