import { Badge } from '@/components/ui/badge'
import { ShieldCheck, CheckCircle2, UserCheck } from 'lucide-react'
import type { BuyerReputationProfile } from '@/lib/reputation/engine'

/**
 * Privacy-safe buyer reliability summary visible to sellers on incoming orders & enquiries.
 * Never exposes private complaints, internal risk notes, or sensitive personal information.
 */
export function BuyerTrustBadge({
  buyer,
}: {
  buyer: BuyerReputationProfile | null | undefined
}) {
  if (!buyer) return null

  const pillTone =
    buyer.reliabilityTier === 'Trusted Buyer'
      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
      : buyer.reliabilityTier === 'Verified Buyer'
      ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300 border-blue-200 dark:border-blue-800'
      : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700'

  return (
    <div className="inline-flex flex-wrap items-center gap-1.5 text-[11px]">
      <Badge
        variant="outline"
        className={`text-[10px] font-bold border px-2 py-0.5 inline-flex items-center gap-1 ${pillTone}`}
      >
        {buyer.reliabilityTier === 'Trusted Buyer' ? (
          <ShieldCheck className="w-3 h-3 shrink-0" />
        ) : (
          <UserCheck className="w-3 h-3 shrink-0" />
        )}
        <span>{buyer.reliabilityTier}</span>
      </Badge>

      {buyer.accountVerified && (
        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 className="w-3 h-3 shrink-0" />
          Account Verified
        </span>
      )}

      <span className="text-[10px] text-slate-500 dark:text-slate-400">
        &bull; {buyer.completedPurchases} completed{' '}
        {buyer.completedPurchases === 1 ? 'order' : 'orders'}
        {buyer.completedPurchases > 0 ? ` (${buyer.completionRatePercent}% clean)` : ''}
        {' '}&bull; Member since {buyer.memberSinceYear}
      </span>
    </div>
  )
}
