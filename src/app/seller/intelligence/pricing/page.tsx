import { getSellerIntelligenceSnapshot } from '../actions'
import { IntelligenceNav } from '@/components/seller/IntelligenceNav'
import { ProGate } from '@/components/seller/ProGate'
import { PriceIntelligenceClient } from './PriceIntelligenceClient'
import { DollarSign } from 'lucide-react'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Product Price Monitoring | Seller Intelligence Centre',
}

export default async function SellerPriceIntelligencePage({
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
      featureTitle="Product Price Monitoring"
      featureDescription="Compare equivalent marketplace listings, calculate product-level margins, and configure price movement alerts."
    >
      <div className="space-y-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs space-y-3">
          <div className="flex items-center gap-2">
            <DollarSign className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900 dark:text-white">
              Product Price Monitoring &amp; Margin Intelligence
            </h1>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Compare equivalent marketplace listings, monitor competitor stock signals, calculate product-level contribution, and simulate pricing scenarios before editing live prices.
          </p>
          <IntelligenceNav />
        </div>

        <PriceIntelligenceClient
          products={data.myProducts}
          comparablesByProduct={data.comparablesByProduct}
          costModelsMap={data.costModelsMap}
          priceAlerts={data.priceAlerts}
          commissionRate={data.commissionRate}
          isProMax={data.isProMax}
          initialProductId={params?.product}
        />
      </div>
    </ProGate>
  )
}
