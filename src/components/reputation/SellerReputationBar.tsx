import { Badge } from '@/components/ui/badge'
import { Award, CheckCircle2, Star, ShieldCheck } from 'lucide-react'
import type { SellerTrustTier } from '@/lib/reputation/engine'

interface SellerReputationBarProps {
  score: number
  tier: SellerTrustTier
  tierLabel: string
  completedOrders: number
  hasSufficientHistory: boolean
  averageRating?: number | null
  verifiedReviewCount?: number
  productAccuracyPercent?: number
  fulfilmentRatePercent?: number
  compact?: boolean
}

function getTierColors(tier: SellerTrustTier) {
  if (tier === 'T3') {
    return {
      pill: 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
      bar: 'bg-emerald-500',
      scoreText: 'text-emerald-700 dark:text-emerald-400',
    }
  }
  if (tier === 'T2') {
    return {
      pill: 'bg-blue-50 text-blue-800 dark:bg-blue-950/80 dark:text-blue-300 border-blue-200 dark:border-blue-800',
      bar: 'bg-blue-600',
      scoreText: 'text-blue-700 dark:text-blue-400',
    }
  }
  return {
    pill: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700',
    bar: 'bg-blue-500',
    scoreText: 'text-slate-900 dark:text-white',
  }
}

function getBarColorByScore(score: number) {
  if (score >= 90) return 'bg-emerald-500'
  if (score >= 80) return 'bg-blue-600'
  if (score >= 65) return 'bg-amber-500'
  return 'bg-rose-500'
}

export function SellerReputationBar({
  score,
  tier,
  tierLabel,
  completedOrders,
  hasSufficientHistory,
  averageRating,
  verifiedReviewCount = 0,
  productAccuracyPercent,
  fulfilmentRatePercent,
  compact = false,
}: SellerReputationBarProps) {
  const safeScore = Math.max(0, Math.min(100, Math.round(score)))
  const colors = getTierColors(tier)
  const barColor = getBarColorByScore(safeScore)

  return (
    <div
      className={
        compact
          ? 'space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800'
          : 'p-4 rounded-2xl bg-slate-50/90 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800 space-y-3'
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Award className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
          <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
            Seller Reputation:{' '}
            <strong className={`font-black ${colors.scoreText}`}>
              {safeScore}/100
            </strong>
          </span>
          {!hasSufficientHistory && (
            <span className="text-[10px] font-semibold text-slate-400">
              (Building history)
            </span>
          )}
        </div>

        <Badge
          variant="outline"
          className={`text-[10px] font-extrabold border px-2 py-0.5 ${colors.pill}`}
        >
          {tierLabel}
        </Badge>
      </div>

      {/* Visual Progress Bar */}
      <div
        className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden"
        role="progressbar"
        aria-valuenow={safeScore}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`Seller Reputation ${safeScore} out of 100`}
      >
        <div
          className={`h-full rounded-full transition-all duration-300 ${barColor}`}
          style={{ width: `${safeScore}%` }}
        />
      </div>

      {/* Data-backed stats line */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
        <span className="inline-flex items-center gap-1 font-semibold text-slate-700 dark:text-slate-300">
          <CheckCircle2 className="w-3 h-3 text-emerald-500 shrink-0" />
          {completedOrders} verified {completedOrders === 1 ? 'sale' : 'sales'}
        </span>

        {averageRating !== null && averageRating !== undefined && verifiedReviewCount > 0 && (
          <span className="inline-flex items-center gap-1 font-semibold text-slate-700 dark:text-slate-300">
            <Star className="w-3 h-3 text-amber-500 fill-amber-400 shrink-0" />
            {averageRating}/5 ({verifiedReviewCount})
          </span>
        )}

        {!compact && productAccuracyPercent !== undefined && (
          <span>Accuracy: {productAccuracyPercent}%</span>
        )}

        {!compact && fulfilmentRatePercent !== undefined && (
          <span>Fulfilment: {fulfilmentRatePercent}%</span>
        )}
      </div>

      {!compact && (
        <p className="text-[10px] text-slate-400 flex items-center gap-1 leading-relaxed">
          <ShieldCheck className="w-3 h-3 shrink-0 text-slate-400" />
          <span>
            Calculated from verified BenchTech transaction performance—independent from identity verification or paid plans.
          </span>
        </p>
      )}
    </div>
  )
}
