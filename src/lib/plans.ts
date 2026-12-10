export type SellerPlanTier = 'free' | 'pro' | 'pro_max'

export interface SellerPlanDefinition {
  id: SellerPlanTier
  name: string
  monthlyPriceNaira: number
  commissionRatePercent: number
  giftedListings: number
  monthlyAdCreditNaira: number
  maxImagesPerListing: number
  unlimitedPayPerListing: boolean
  tagline: string
  features: string[]
}

export const SELLER_PLAN_DEFINITIONS: Record<SellerPlanTier, SellerPlanDefinition> = {
  free: {
    id: 'free',
    name: 'Free Seller',
    monthlyPriceNaira: 0,
    commissionRatePercent: 7,
    giftedListings: 5,
    monthlyAdCreditNaira: 0,
    maxImagesPerListing: 10,
    unlimitedPayPerListing: true,
    tagline: 'Start selling verified tech hardware with zero monthly fee.',
    features: [
      '5 gifted free listings included',
      'Unlimited additional listings (pay-per-listing from wallet)',
      'Standard 7% marketplace commission',
      'Full escrow checkout & Abuja courier dispatch',
      'In-app buyer enquiries & TechTrust verification eligibility',
    ],
  },
  pro: {
    id: 'pro',
    name: 'Seller Pro',
    monthlyPriceNaira: 5000,
    commissionRatePercent: 5,
    giftedListings: 25,
    monthlyAdCreditNaira: 2500,
    maxImagesPerListing: 20,
    unlimitedPayPerListing: true,
    tagline: 'Lower commission, 25 gifted listings, and single-store Business & Intelligence tools.',
    features: [
      '25 gifted free listings included + unlimited pay-per-listing',
      '5% reduced marketplace commission',
      '₦2,500 monthly Ad & Listing Wallet credit',
      'Bulk CSV import, Inventory Manager, Reports & Customer CRM',
      'Price Monitoring, Profit Calculator & up to 5 Price Alerts',
      'Buyer Demand Radar & Listing Quality Optimiser',
      'Promotion Scheduler & Store Promo Codes',
    ],
  },
  pro_max: {
    id: 'pro_max',
    name: 'Seller Pro Max',
    monthlyPriceNaira: 12000,
    commissionRatePercent: 5,
    giftedListings: 75,
    monthlyAdCreditNaira: 5000,
    maxImagesPerListing: 25,
    unlimitedPayPerListing: true,
    tagline: 'Built for high-volume & multi-branch Abuja retailers with teams.',
    features: [
      '75 gifted free listings included + unlimited pay-per-listing',
      '5% reduced marketplace commission',
      '₦5,000 monthly Ad & Listing Wallet credit (2× Pro)',
      'Everything in Seller Pro',
      'Multi-Branch Store Management & auditable stock transfers',
      'Seller Team Accounts, Role Permissions (RBAC) & Audit Log',
      'Cross-Module Intelligence Recommendations',
      'Pricing Scenario Simulator & unlimited price alerts',
      'Controlled Listing A/B Testing & Bulk Listing Optimiser',
    ],
  },
}

export function normalizeSellerPlanTier(
  profile?: Record<string, unknown> | null
): SellerPlanTier {
  if (!profile) return 'free'
  const rawPlan = String(profile.seller_plan || '').toLowerCase()
  const rawTier = String(profile.subscription_tier || '').toLowerCase()
  const rawLegacy = String(profile.subscription_plan || '').toLowerCase()

  if (rawPlan === 'pro_max' || rawTier === 'pro_max' || rawLegacy === 'pro_max') {
    return 'pro_max'
  }
  if (
    rawPlan === 'pro' ||
    rawTier === 'pro' ||
    rawLegacy === 'professional' ||
    rawLegacy === 'pro' ||
    rawLegacy === 'standard'
  ) {
    return 'pro'
  }
  return 'free'
}

// Backwards-compatible alias for legacy imports
export interface PlanDetails {
  id: 'free' | 'standard' | 'professional'
  name: string
  price: number
  maxListings: number
  maxImages: number
  promoCredits: number
  features: string[]
}

export const SELLER_PLANS: Record<string, PlanDetails> = {
  free: {
    id: 'free',
    name: SELLER_PLAN_DEFINITIONS.free.name,
    price: SELLER_PLAN_DEFINITIONS.free.monthlyPriceNaira,
    maxListings: SELLER_PLAN_DEFINITIONS.free.giftedListings,
    maxImages: SELLER_PLAN_DEFINITIONS.free.maxImagesPerListing,
    promoCredits: SELLER_PLAN_DEFINITIONS.free.monthlyAdCreditNaira,
    features: SELLER_PLAN_DEFINITIONS.free.features,
  },
  standard: {
    id: 'standard',
    name: SELLER_PLAN_DEFINITIONS.pro.name,
    price: SELLER_PLAN_DEFINITIONS.pro.monthlyPriceNaira,
    maxListings: SELLER_PLAN_DEFINITIONS.pro.giftedListings,
    maxImages: SELLER_PLAN_DEFINITIONS.pro.maxImagesPerListing,
    promoCredits: SELLER_PLAN_DEFINITIONS.pro.monthlyAdCreditNaira,
    features: SELLER_PLAN_DEFINITIONS.pro.features,
  },
  professional: {
    id: 'professional',
    name: SELLER_PLAN_DEFINITIONS.pro_max.name,
    price: SELLER_PLAN_DEFINITIONS.pro_max.monthlyPriceNaira,
    maxListings: SELLER_PLAN_DEFINITIONS.pro_max.giftedListings,
    maxImages: SELLER_PLAN_DEFINITIONS.pro_max.maxImagesPerListing,
    promoCredits: SELLER_PLAN_DEFINITIONS.pro_max.monthlyAdCreditNaira,
    features: SELLER_PLAN_DEFINITIONS.pro_max.features,
  },
}
