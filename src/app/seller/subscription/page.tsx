import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getPlatformPolicyConfig } from '@/lib/platformSettings'
import { getSellerListingBillingSummary } from '@/lib/seller/listingBilling'
import { SubscriptionPlansClient } from './SubscriptionPlansClient'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Seller Plans & Unlimited Listings | BenchTech',
}

export default async function SellerSubscriptionPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login?next=/seller/subscription')
  }

  const [policy, billing] = await Promise.all([
    getPlatformPolicyConfig(),
    getSellerListingBillingSummary(user.id),
  ])

  return (
    <SubscriptionPlansClient
      extraListingFeeNaira={policy.extraListingFeeNaira}
      standardCommissionRate={policy.standardCommissionRate}
      proCommissionRate={policy.proCommissionRate}
      initialCurrentPlan={billing.tier}
      remainingGiftedCredits={billing.remainingFreeCredits}
      totalGiftedCredits={billing.totalGiftedAndPackCredits}
      walletBalanceNaira={billing.walletBalanceNaira}
      userEmail={user.email || ''}
      userId={user.id}
    />
  )
}
