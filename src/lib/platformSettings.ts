import { getAdminDb } from '@/lib/supabase/admin'

export type ApprovedProofMethod = 'otp' | 'otp_and_photo' | 'otp_or_signature'

export interface PlatformPolicyConfig {
  standardCommissionRate: number
  proCommissionRate: number
  promoteAdFeeRate: number
  extraListingFeeNaira: number
  deliveryFeeNaira: number
  deliveryPartnerSplitPercent: number
  buyerProtectionDays: number
  approvedProofMethod: ApprovedProofMethod
  minWithdrawalAmount: number
  autoFlagOrderThreshold: number
  cpcMin: number
  cpcSuggested: number
  cpcMax: number
  minDailyBudget: number
  attributionWindowDays: number
  maintenanceMode: boolean
  updatedAt: string | null
}

export const DEFAULT_PLATFORM_POLICY: PlatformPolicyConfig = {
  standardCommissionRate: 7.0,
  proCommissionRate: 5.0,
  promoteAdFeeRate: 2.5,
  extraListingFeeNaira: 250,
  deliveryFeeNaira: 2500,
  deliveryPartnerSplitPercent: 80,
  buyerProtectionDays: 3,
  approvedProofMethod: 'otp',
  minWithdrawalAmount: 2000,
  autoFlagOrderThreshold: 800000,
  cpcMin: 50,
  cpcSuggested: 100,
  cpcMax: 500,
  minDailyBudget: 1000,
  attributionWindowDays: 7,
  maintenanceMode: false,
  updatedAt: null,
}

const POLICY_CACHE_TTL_MS = 60_000
let cachedPolicy: { data: PlatformPolicyConfig; expiresAt: number } | null = null
let inFlightPolicy: Promise<PlatformPolicyConfig> | null = null

export function invalidatePlatformPolicyCache() {
  cachedPolicy = null
}

export async function getPlatformPolicyConfig(options?: {
  bypassCache?: boolean
}): Promise<PlatformPolicyConfig> {
  const now = Date.now()
  if (!options?.bypassCache && cachedPolicy && cachedPolicy.expiresAt > now) {
    return cachedPolicy.data
  }
  if (!options?.bypassCache && inFlightPolicy) {
    return inFlightPolicy
  }

  const runner = (async (): Promise<PlatformPolicyConfig> => {
    try {
      const adminDb = getAdminDb()
      const [{ data: psRow }, { data: latestAudit }] = await Promise.all([
        adminDb
          .from('platform_settings')
          .select('*')
          .eq('id', 'global_config')
          .maybeSingle(),
        adminDb
          .from('audit_events')
          .select('metadata, created_at')
          .eq('action', 'admin_updated_platform_settings')
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
      ])

      const meta = (latestAudit?.metadata || {}) as Record<string, unknown>

      const toNum = (v: unknown, fallback: number, min = 0, max = 100000000) => {
        const n = Number(v)
        if (!Number.isFinite(n) || n < min || n > max) return fallback
        return n
      }

      const proofMethodRaw = String(
        meta.approvedProofMethod || meta.approved_proof_method || 'otp'
      )
      const approvedProofMethod: ApprovedProofMethod =
        proofMethodRaw === 'otp_and_photo' || proofMethodRaw === 'otp_or_signature'
          ? proofMethodRaw
          : 'otp'

      const result: PlatformPolicyConfig = {
        standardCommissionRate: toNum(
          meta.standardCommission ??
            meta.standardCommissionRate ??
            meta.standard_commission_rate ??
            psRow?.marketplace_commission_rate,
          DEFAULT_PLATFORM_POLICY.standardCommissionRate,
          0,
          50
        ),
        proCommissionRate: toNum(
          meta.proCommission ??
            meta.proCommissionRate ??
            meta.pro_commission_rate,
          DEFAULT_PLATFORM_POLICY.proCommissionRate,
          0,
          50
        ),
        promoteAdFeeRate: toNum(
          meta.adSaleFee ?? meta.promoteAdFeeRate ?? psRow?.promote_product_rate,
          DEFAULT_PLATFORM_POLICY.promoteAdFeeRate,
          0,
          30
        ),
        extraListingFeeNaira: toNum(
          meta.extraListingFeeNaira ??
            meta.extraListingFee ??
            meta.extra_listing_fee_naira ??
            meta.extra_listing_fee,
          DEFAULT_PLATFORM_POLICY.extraListingFeeNaira,
          0,
          5000
        ),
        deliveryFeeNaira: toNum(
          meta.abujaDispatchFee ??
            meta.deliveryFeeNaira ??
            meta.dispatch_fee ??
            meta.delivery_fee,
          DEFAULT_PLATFORM_POLICY.deliveryFeeNaira,
          0,
          100000
        ),
        deliveryPartnerSplitPercent: toNum(
          meta.deliveryPartnerSplitPercent ?? meta.delivery_partner_split_percent,
          DEFAULT_PLATFORM_POLICY.deliveryPartnerSplitPercent,
          10,
          100
        ),
        buyerProtectionDays: toNum(
          meta.inspectionDays ??
            meta.buyerProtectionDays ??
            meta.inspection_window_days,
          DEFAULT_PLATFORM_POLICY.buyerProtectionDays,
          1,
          30
        ),
        approvedProofMethod,
        minWithdrawalAmount: toNum(
          meta.minWithdrawalAmount ?? meta.min_withdrawal,
          DEFAULT_PLATFORM_POLICY.minWithdrawalAmount,
          500,
          1000000
        ),
        autoFlagOrderThreshold: toNum(
          meta.highValueThreshold ??
            meta.autoFlagOrderThreshold ??
            meta.risk_threshold,
          DEFAULT_PLATFORM_POLICY.autoFlagOrderThreshold,
          50000,
          50000000
        ),
        cpcMin: toNum(psRow?.cpc_min, DEFAULT_PLATFORM_POLICY.cpcMin, 10, 5000),
        cpcSuggested: toNum(
          psRow?.cpc_suggested,
          DEFAULT_PLATFORM_POLICY.cpcSuggested,
          10,
          5000
        ),
        cpcMax: toNum(psRow?.cpc_max, DEFAULT_PLATFORM_POLICY.cpcMax, 50, 50000),
        minDailyBudget: toNum(
          psRow?.min_daily_budget,
          DEFAULT_PLATFORM_POLICY.minDailyBudget,
          500,
          1000000
        ),
        attributionWindowDays: toNum(
          psRow?.attribution_window_days,
          DEFAULT_PLATFORM_POLICY.attributionWindowDays,
          1,
          30
        ),
        maintenanceMode: Boolean(meta.maintenanceMode ?? meta.maintenance_mode),
        updatedAt:
          (latestAudit?.created_at as string | undefined) ||
          (psRow?.updated_at as string | undefined) ||
          null,
      }
      cachedPolicy = { data: result, expiresAt: Date.now() + POLICY_CACHE_TTL_MS }
      return result
    } catch {
      return DEFAULT_PLATFORM_POLICY
    } finally {
      inFlightPolicy = null
    }
  })()

  if (!options?.bypassCache) {
    inFlightPolicy = runner
  }
  return runner
}
