import { getSellerIntelligenceSnapshot } from '../actions'
import { IntelligenceNav } from '@/components/seller/IntelligenceNav'
import { ProGate } from '@/components/seller/ProGate'
import { ListingOptimiserClient } from './ListingOptimiserClient'
import { CheckSquare } from 'lucide-react'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Listing & Conversion Optimiser | Seller Intelligence Centre',
}

export default async function SellerListingOptimiserPage({
  searchParams,
}: {
  searchParams: Promise<{ product?: string }>
}) {
  const params = await searchParams
  const data = await getSellerIntelligenceSnapshot()

  return (
    <ProGate
      profile={data.profile}
      requiredTier="pro"
      featureTitle="Listing & Conversion Optimiser"
      featureDescription="Audit category specs, inspect image resolution, diagnose funnel drop-offs, and publish structured listing improvements."
    >
      <div className="space-y-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs space-y-3">
          <div className="flex items-center gap-2">
            <CheckSquare className="w-5 h-5 text-purple-600 dark:text-purple-400" />
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900 dark:text-white">
              Listing &amp; Conversion Optimiser
            </h1>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Audit category-specific specs, inspect image resolution, diagnose funnel drop-offs honestly, and approve structured listing updates.
          </p>
          <IntelligenceNav />
        </div>

        <ListingOptimiserClient
          products={data.myProducts}
          qualityByProduct={data.qualityByProduct}
          funnelByProduct={data.funnelByProduct}
          abTests={data.abTests}
          isProMax={data.isProMax}
          initialProductId={params?.product}
        />
      </div>
    </ProGate>
  )
}
