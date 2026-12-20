import { getAdminDb, isAdminProfile } from '@/lib/supabase/admin'
import { getPlatformPolicyConfig } from '@/lib/platformSettings'
import {
  normalizeSellerPlanTier,
  SELLER_PLAN_DEFINITIONS,
  type SellerPlanTier,
} from '@/lib/plans'

export interface SellerListingBillingSummary {
  sellerId: string
  tier: SellerPlanTier
  tierName: string
  isAdminBypass: boolean
  extraListingFeeNaira: number
  tierGiftedCredits: number
  adminGiftedCredits: number
  purchasedPackCredits: number
  totalGiftedAndPackCredits: number
  usedFreeCredits: number
  remainingFreeCredits: number
  activeListingsCount: number
  totalListingsCount: number
  paidWalletListingsCount: number
  walletBalanceNaira: number
  affordableWalletListings: number
  nextListingCostNaira: number
  canPublishNextListing: boolean
  recentGiftEvents: Array<{
    id: string
    creditsAdded: number
    reason: string
    createdAt: string
  }>
}

/**
 * Computes a seller's live gifted listing credits, purchased listing packs,
 * active listings count, wallet balance, and next-listing cost.
 *
 * Business model:
 * - No hard listing cap on any tier (unlimited listings for everyone).
 * - Each tier includes complimentary gifted credits (Free: 5, Pro: 25, Pro Max: 75).
 * - Admin can gift additional free listing credits anytime.
 * - Sellers can also purchase listing credit packs via Paystack.
 * - Once gifted/pack credits reach 0, extra listings auto-deduct `extraListingFeeNaira`
 *   (default ₦250, configurable in Admin Settings) from `ad_wallets.balance`.
 */
const BILLING_CACHE_TTL_MS = 30_000
const BILLING_CACHE_MAX = 200
const sellerBillingCache = new Map<
  string,
  { data: SellerListingBillingSummary; expiresAt: number }
>()

export function invalidateSellerBillingCache(sellerId?: string) {
  if (sellerId) {
    sellerBillingCache.delete(sellerId)
  } else {
    sellerBillingCache.clear()
  }
}

export async function getSellerListingBillingSummary(
  sellerId: string,
  options?: { bypassCache?: boolean }
): Promise<SellerListingBillingSummary> {
  if (!options?.bypassCache) {
    const hit = sellerBillingCache.get(sellerId)
    if (hit && hit.expiresAt > Date.now()) {
      return hit.data
    }
  }

  const adminDb = getAdminDb()

  const [
    { data: profile },
    { data: wallet },
    { data: products },
    { data: creditEvents },
    { data: debitEvents },
    policy,
  ] = await Promise.all([
    adminDb
      .from('profiles')
      .select(
        'id, role, roles, is_admin, seller_plan, subscription_tier, subscription_plan, listing_credits'
      )
      .eq('id', sellerId)
      .maybeSingle(),
    adminDb
      .from('ad_wallets')
      .select('balance, total_spent')
      .eq('seller_id', sellerId)
      .maybeSingle(),
    adminDb
      .from('products')
      .select('id, status')
      .eq('seller_id', sellerId),
    adminDb
      .from('audit_events')
      .select('id, action, metadata, created_at')
      .eq('target_id', sellerId)
      .in('action', ['admin_gifted_listing_credits', 'listing_credit_pack_settled'])
      .order('created_at', { ascending: false })
      .limit(200),
    adminDb
      .from('audit_events')
      .select('id, action, metadata')
      .eq('actor_id', sellerId)
      .in('action', ['listing_free_credit_used', 'listing_fee_charged'])
      .limit(1000),
    getPlatformPolicyConfig(),
  ])

  const tier = normalizeSellerPlanTier(profile as Record<string, unknown> | null)
  const planDef = SELLER_PLAN_DEFINITIONS[tier]
  const isAdminBypass = isAdminProfile(profile as Record<string, unknown> | null)
  const extraListingFeeNaira = Math.max(0, Math.round(policy.extraListingFeeNaira))

  let adminGiftedCredits = 0
  let purchasedPackCredits = 0
  const recentGiftEvents: SellerListingBillingSummary['recentGiftEvents'] = []

  for (const ev of creditEvents || []) {
    const meta = (ev.metadata || {}) as Record<string, unknown>
    const qty = Math.max(0, Math.floor(Number(meta.credits_added || meta.credits || 0)))
    if (ev.action === 'admin_gifted_listing_credits') {
      adminGiftedCredits += qty
      if (recentGiftEvents.length < 10 && qty > 0) {
        recentGiftEvents.push({
          id: ev.id,
          creditsAdded: qty,
          reason: String(meta.reason || 'Complimentary gift from BenchTech'),
          createdAt: ev.created_at,
        })
      }
    } else if (ev.action === 'listing_credit_pack_settled') {
      purchasedPackCredits += qty
    }
  }

  let freeCreditEventsCount = 0
  let paidWalletListingsCount = 0
  for (const ev of debitEvents || []) {
    const meta = (ev.metadata || {}) as Record<string, unknown>
    const units = Math.max(1, Math.floor(Number(meta.count || 1)))
    if (ev.action === 'listing_free_credit_used') {
      freeCreditEventsCount += units
    } else if (ev.action === 'listing_fee_charged') {
      paidWalletListingsCount += units
    }
  }

  const allProds = products || []
  const totalListingsCount = allProds.length
  const activeListingsCount = allProds.filter((p) => p.status === 'published').length

  // Account for legacy products created before free-credit event tracking
  const legacyFreeUsed = Math.max(0, totalListingsCount - paidWalletListingsCount)
  const usedFreeCredits = Math.max(freeCreditEventsCount, legacyFreeUsed)

  const tierGiftedCredits = planDef.giftedListings
  const totalGiftedAndPackCredits =
    tierGiftedCredits + adminGiftedCredits + purchasedPackCredits
  const remainingFreeCredits = Math.max(0, totalGiftedAndPackCredits - usedFreeCredits)

  const walletBalanceNaira = Math.max(0, Math.round(Number(wallet?.balance || 0)))
  const affordableWalletListings =
    extraListingFeeNaira > 0
      ? Math.floor(walletBalanceNaira / extraListingFeeNaira)
      : 9999

  const nextListingCostNaira =
    isAdminBypass || remainingFreeCredits > 0 ? 0 : extraListingFeeNaira
  const canPublishNextListing =
    nextListingCostNaira === 0 || walletBalanceNaira >= nextListingCostNaira

  const summary: SellerListingBillingSummary = {
    sellerId,
    tier,
    tierName: planDef.name,
    isAdminBypass,
    extraListingFeeNaira,
    tierGiftedCredits,
    adminGiftedCredits,
    purchasedPackCredits,
    totalGiftedAndPackCredits,
    usedFreeCredits,
    remainingFreeCredits,
    activeListingsCount,
    totalListingsCount,
    paidWalletListingsCount,
    walletBalanceNaira,
    affordableWalletListings,
    nextListingCostNaira,
    canPublishNextListing,
    recentGiftEvents,
  }

  if (sellerBillingCache.size >= BILLING_CACHE_MAX) {
    const oldestKey = sellerBillingCache.keys().next().value
    if (oldestKey) sellerBillingCache.delete(oldestKey)
  }
  sellerBillingCache.set(sellerId, {
    data: summary,
    expiresAt: Date.now() + BILLING_CACHE_TTL_MS,
  })

  return summary
}

export interface ListingChargeSettlement {
  ok: boolean
  error?: string
  requiresWalletTopUp?: boolean
  feeRequiredNaira: number
  walletBalanceNaira: number
  freeCreditsUsed: number
  paidListingsCount: number
  chargedNaira: number
}

/**
 * Dry-run check before inserting product rows so we fail fast when wallet balance
 * is insufficient for extra listings beyond gifted credits.
 */
export async function checkListingPublishingEligibility(
  sellerId: string,
  listingCount = 1
): Promise<ListingChargeSettlement> {
  const count = Math.max(1, Math.floor(listingCount))
  const summary = await getSellerListingBillingSummary(sellerId, { bypassCache: true })

  if (summary.isAdminBypass || summary.extraListingFeeNaira === 0) {
    return {
      ok: true,
      feeRequiredNaira: 0,
      walletBalanceNaira: summary.walletBalanceNaira,
      freeCreditsUsed: Math.min(count, summary.remainingFreeCredits),
      paidListingsCount: 0,
      chargedNaira: 0,
    }
  }

  const freeCreditsUsed = Math.min(count, summary.remainingFreeCredits)
  const paidListingsCount = count - freeCreditsUsed
  const feeRequiredNaira = paidListingsCount * summary.extraListingFeeNaira

  if (feeRequiredNaira > 0 && summary.walletBalanceNaira < feeRequiredNaira) {
    const shortfall = feeRequiredNaira - summary.walletBalanceNaira
    return {
      ok: false,
      requiresWalletTopUp: true,
      feeRequiredNaira,
      walletBalanceNaira: summary.walletBalanceNaira,
      freeCreditsUsed,
      paidListingsCount,
      chargedNaira: 0,
      error:
        count === 1
          ? `Your gifted free listings are used up. Publishing an extra listing costs ₦${feeRequiredNaira.toLocaleString()} from your Seller Wallet (balance: ₦${summary.walletBalanceNaira.toLocaleString()}). Top up at least ₦${shortfall.toLocaleString()} to publish immediately.`
          : `Importing ${count} listings uses ${freeCreditsUsed} gifted credit(s) and requires ₦${feeRequiredNaira.toLocaleString()} for ${paidListingsCount} extra listing(s) (₦${summary.extraListingFeeNaira.toLocaleString()} each). Your Seller Wallet balance is ₦${summary.walletBalanceNaira.toLocaleString()}.`,
    }
  }

  return {
    ok: true,
    feeRequiredNaira,
    walletBalanceNaira: summary.walletBalanceNaira,
    freeCreditsUsed,
    paidListingsCount,
    chargedNaira: 0,
  }
}

/**
 * Authoritatively verifies and charges listing credits / wallet balance
 * for `listingCount` new listings (1 for single listing, N for CSV bulk import).
 * Automatically consumes gifted credits first, then deducts `extraListingFeeNaira`
 * per extra listing from `ad_wallets.balance`.
 */
export async function settleListingPublishingFee(params: {
  sellerId: string
  listingCount: number
  productIdOrBatchRef: string
  description: string
}): Promise<ListingChargeSettlement> {
  const count = Math.max(1, Math.floor(params.listingCount))
  const summary = await getSellerListingBillingSummary(params.sellerId, {
    bypassCache: true,
  })

  if (summary.isAdminBypass || summary.extraListingFeeNaira === 0) {
    return {
      ok: true,
      feeRequiredNaira: 0,
      walletBalanceNaira: summary.walletBalanceNaira,
      freeCreditsUsed: Math.min(count, summary.remainingFreeCredits),
      paidListingsCount: 0,
      chargedNaira: 0,
    }
  }

  const freeCreditsUsed = Math.min(count, summary.remainingFreeCredits)
  const paidListingsCount = count - freeCreditsUsed
  const feeRequiredNaira = paidListingsCount * summary.extraListingFeeNaira

  if (feeRequiredNaira > 0 && summary.walletBalanceNaira < feeRequiredNaira) {
    const shortfall = feeRequiredNaira - summary.walletBalanceNaira
    return {
      ok: false,
      requiresWalletTopUp: true,
      feeRequiredNaira,
      walletBalanceNaira: summary.walletBalanceNaira,
      freeCreditsUsed,
      paidListingsCount,
      chargedNaira: 0,
      error:
        count === 1
          ? `Your gifted free listings are used up. Publishing an extra listing costs ₦${feeRequiredNaira.toLocaleString()} from your Seller Wallet (balance: ₦${summary.walletBalanceNaira.toLocaleString()}). Top up at least ₦${shortfall.toLocaleString()} to publish immediately.`
          : `Importing ${count} listings uses ${freeCreditsUsed} gifted credit(s) and requires ₦${feeRequiredNaira.toLocaleString()} for ${paidListingsCount} extra listing(s) (₦${summary.extraListingFeeNaira.toLocaleString()} each). Your Seller Wallet balance is ₦${summary.walletBalanceNaira.toLocaleString()}.`,
    }
  }

  const adminDb = getAdminDb()
  const now = new Date().toISOString()

  // Deduct wallet balance first if paid listings > 0
  if (feeRequiredNaira > 0) {
    const { data: freshWallet } = await adminDb
      .from('ad_wallets')
      .select('balance, total_spent')
      .eq('seller_id', params.sellerId)
      .maybeSingle()

    const liveBalance = Math.round(Number(freshWallet?.balance || 0))
    if (liveBalance < feeRequiredNaira) {
      return {
        ok: false,
        requiresWalletTopUp: true,
        feeRequiredNaira,
        walletBalanceNaira: liveBalance,
        freeCreditsUsed,
        paidListingsCount,
        chargedNaira: 0,
        error: `Insufficient Seller Wallet balance (₦${liveBalance.toLocaleString()}). ₦${feeRequiredNaira.toLocaleString()} required to publish.`,
      }
    }

    const nextBalance = liveBalance - feeRequiredNaira
    const nextSpent = Math.round(Number(freshWallet?.total_spent || 0)) + feeRequiredNaira

    const { error: walletErr } = await adminDb
      .from('ad_wallets')
      .update({
        balance: nextBalance,
        total_spent: nextSpent,
        updated_at: now,
      })
      .eq('seller_id', params.sellerId)

    if (walletErr) {
      return {
        ok: false,
        feeRequiredNaira,
        walletBalanceNaira: liveBalance,
        freeCreditsUsed: 0,
        paidListingsCount: 0,
        chargedNaira: 0,
        error: 'Unable to process Seller Wallet deduction. Please retry.',
      }
    }

    const txRef = `LISTING-${Date.now()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`
    try {
      await adminDb.from('ad_wallet_transactions').insert({
        seller_id: params.sellerId,
        reference: txRef,
        amount: -feeRequiredNaira,
        created_at: now,
      })
    } catch {}

    await adminDb.from('audit_events').insert({
      actor_id: params.sellerId,
      action: 'listing_fee_charged',
      target_type: 'product',
      target_id: params.productIdOrBatchRef,
      result: 'paid',
      metadata: {
        count: paidListingsCount,
        unit_fee_naira: summary.extraListingFeeNaira,
        total_fee_naira: feeRequiredNaira,
        wallet_reference: txRef,
        description: params.description,
      },
    })
  }

  if (freeCreditsUsed > 0) {
    await adminDb.from('audit_events').insert({
      actor_id: params.sellerId,
      action: 'listing_free_credit_used',
      target_type: 'product',
      target_id: params.productIdOrBatchRef,
      result: 'consumed',
      metadata: {
        count: freeCreditsUsed,
        description: params.description,
      },
    })
  }

  invalidateSellerBillingCache(params.sellerId)

  return {
    ok: true,
    feeRequiredNaira,
    walletBalanceNaira: summary.walletBalanceNaira - feeRequiredNaira,
    freeCreditsUsed,
    paidListingsCount,
    chargedNaira: feeRequiredNaira,
  }
}
