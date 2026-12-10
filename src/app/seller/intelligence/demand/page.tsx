import { getSellerIntelligenceSnapshot } from '../actions'
import { IntelligenceNav } from '@/components/seller/IntelligenceNav'
import { ProGate } from '@/components/seller/ProGate'
import { DemandRadarClient } from './DemandRadarClient'
import { Radar } from 'lucide-react'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Buyer Demand Radar | Seller Intelligence Centre',
}

export default async function SellerDemandRadarPage() {
  const data = await getSellerIntelligenceSnapshot()

  return (
    <ProGate
      profile={data.profile}
      requiredTier="pro"
      featureTitle="Buyer Demand Radar"
      featureDescription="Track aggregated Abuja buyer intent signals, supply gaps, and unmet hardware demand."
    >
      <div className="space-y-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs space-y-3">
          <div className="flex items-center gap-2">
            <Radar className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900 dark:text-white">
              Buyer Demand Radar
            </h1>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Track aggregated buyer-intent signals, emerging hardware trends, explainable opportunity scores, and unmet demand across Abuja.
          </p>
          <IntelligenceNav />
        </div>

        <DemandRadarClient
          trends={data.demandTrends}
          watchlist={data.demandWatchlist}
        />
      </div>
    </ProGate>
  )
}
