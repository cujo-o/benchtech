import { getPlatformPolicyConfig } from '@/lib/platformSettings'
import { PlatformSettingsClient } from './PlatformSettingsClient'

export const dynamic = 'force-dynamic'

export default async function AdminPlatformSettingsPage() {
  const policy = await getPlatformPolicyConfig()

  const initialSettings = {
    standardCommission: policy.standardCommissionRate,
    proCommission: policy.proCommissionRate,
    adSaleFee: policy.promoteAdFeeRate,
    extraListingFeeNaira: policy.extraListingFeeNaira,
    inspectionDays: policy.buyerProtectionDays,
    highValueThreshold: policy.autoFlagOrderThreshold,
    minWithdrawalAmount: policy.minWithdrawalAmount,
    abujaDispatchFee: policy.deliveryFeeNaira,
    deliveryPartnerSplitPercent: policy.deliveryPartnerSplitPercent,
    approvedProofMethod: policy.approvedProofMethod,
    lastUpdated: policy.updatedAt,
  }

  return <PlatformSettingsClient initialSettings={initialSettings} />
}
