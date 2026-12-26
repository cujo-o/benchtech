import { getAdminDb } from '@/lib/supabase/admin'
import {
  DEFAULT_STOREFRONT_EXTENDED,
  formatGeneralOperatingArea,
  type SellerStorefrontExtendedProfile,
} from '@/lib/reputation/storefrontConstants'

/**
 * Official BenchTech Seller Tiers (STRICTLY 3 tiers: T1, T2, T3 — NO T0, NO rolling reserves).
 */
export type SellerTrustTier = 'T1' | 'T2' | 'T3'

export interface SellerTierDefinition {
  tier: SellerTrustTier
  name: string
  shortLabel: string
  fullLabel: string
  immediatePercent: number
  holdPercent: number
  settlementSummary: string
  description: string
  requirements: {
    minScore: number
    minCompletedOrders: number
    minFulfilmentRate: number
    minAccuracyRate: number
    maxConfirmedFaultRate: number
    minAvgRating: number
    minVerifiedReviews: number
    minActiveMonths: number
  }
}

export const SELLER_TIER_DEFINITIONS: Record<SellerTrustTier, SellerTierDefinition> = {
  T1: {
    tier: 'T1',
    name: 'Developing Seller',
    shortLabel: 'T1 – Developing',
    fullLabel: 'T1 – Developing Seller',
    immediatePercent: 0,
    holdPercent: 100,
    settlementSummary: '100% released after the 72-hour Buyer Protection period.',
    description:
      'Building verified transaction history on BenchTech. Consistent fulfilment, accurate listings, and satisfied buyers unlock T2.',
    requirements: {
      minScore: 0,
      minCompletedOrders: 0,
      minFulfilmentRate: 0,
      minAccuracyRate: 0,
      maxConfirmedFaultRate: 100,
      minAvgRating: 0,
      minVerifiedReviews: 0,
      minActiveMonths: 0,
    },
  },
  T2: {
    tier: 'T2',
    name: 'Established Seller',
    shortLabel: 'T2 – Established',
    fullLabel: 'T2 – Established Seller',
    immediatePercent: 50,
    holdPercent: 50,
    settlementSummary:
      '50% released immediately after verified delivery; remaining 50% released after the 72-hour Buyer Protection period.',
    description:
      'Proven marketplace track record with strong product accuracy, high fulfilment reliability, and verified customer satisfaction.',
    requirements: {
      minScore: 80,
      minCompletedOrders: 15,
      minFulfilmentRate: 95,
      minAccuracyRate: 95,
      maxConfirmedFaultRate: 3,
      minAvgRating: 4.3,
      minVerifiedReviews: 3,
      minActiveMonths: 1,
    },
  },
  T3: {
    tier: 'T3',
    name: 'Trusted Seller',
    shortLabel: 'T3 – Trusted',
    fullLabel: 'T3 – Trusted Seller',
    immediatePercent: 100,
    holdPercent: 0,
    settlementSummary:
      '100% released immediately after verified delivery (within 24 hours). Buyer 72-hour protection rights remain fully active.',
    description:
      'BenchTech’s highest earned trust classification—reserved for merchants with substantial verified volume, exceptional accuracy, and consistent long-term reliability.',
    requirements: {
      minScore: 92,
      minCompletedOrders: 50,
      minFulfilmentRate: 98,
      minAccuracyRate: 98,
      maxConfirmedFaultRate: 1,
      minAvgRating: 4.7,
      minVerifiedReviews: 10,
      minActiveMonths: 3,
    },
  },
}

export interface SellerReputationPillar {
  key:
    | 'product_accuracy'
    | 'order_fulfilment'
    | 'delivery_performance'
    | 'customer_satisfaction'
    | 'dispute_conduct'
    | 'consistency'
    | 'responsiveness'
  label: string
  score: number // 0-100
  weightPercent: number
  summary: string
}

export interface SellerReviewSummaryItem {
  orderId: string
  orderNumber: string
  productTitle: string
  buyerName: string
  rating: number
  comment: string
  createdAt: string
  sellerReply: string | null
}

export interface TierProgressMetric {
  label: string
  currentDisplay: string
  targetDisplay: string
  met: boolean
  progressPercent: number
}

export interface SellerReputationReport {
  sellerId: string
  score: number // 0-100
  hasSufficientHistory: boolean
  tier: SellerTrustTier
  tierDef: SellerTierDefinition
  isVerified: boolean
  completedOrders: number
  totalPaidOrders: number
  verifiedDeliveries: number
  sellerCancelledOrders: number
  slaBreaches: number
  totalComplaintsReceived: number
  confirmedSellerFaultDisputes: number
  confirmedFaultRatePercent: number
  averageRating: number | null
  verifiedReviewCount: number
  fulfilmentRatePercent: number
  productAccuracyPercent: number
  deliveryPerformancePercent: number
  responsivenessPercent: number
  activeMonthsCount: number
  unresolvedClawbacksCount: number
  pillars: SellerReputationPillar[]
  positiveIndicators: string[]
  negativeIndicators: string[]
  improvementAreas: string[]
  nextTier: SellerTierDefinition | null
  nextTierProgress: TierProgressMetric[]
  tierHistory: Array<{
    date: string
    event: string
    detail: string
  }>
  verifiedReviews: SellerReviewSummaryItem[]
  storefrontExtended: SellerStorefrontExtendedProfile
}

export interface BuyerReputationProfile {
  buyerId: string
  displayName: string
  accountVerified: boolean
  completedPurchases: number
  totalPaidOrders: number
  completionRatePercent: number
  memberSinceYear: number
  reliabilityTier: 'Trusted Buyer' | 'Verified Buyer' | 'New Buyer'
  reliabilitySummary: string
}

function clamp(val: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, Math.round(val)))
}

function isSellerFaultDispute(
  dispute: {
    status?: string | null
    resolution?: string | null
    resolution_notes?: string | null
    reason?: string | null
  },
  faultMap: Map<string, string>
): boolean {
  // CRITICAL RULE (Section 2.2): A buyer merely submitting a complaint MUST NOT
  // reduce a seller's reputation. Only confirmed seller-fault resolutions count.
  const status = String(dispute.status || '').toLowerCase()
  const resolution = String(dispute.resolution || '').toLowerCase()
  const isResolvedAgainstSeller =
    (status === 'resolved' || status === 'closed') &&
    (resolution === 'refund_buyer' || resolution === 'partial_refund')

  if (!isResolvedAgainstSeller) return false

  const taggedFault = (faultMap.get(String(dispute.resolution_notes || '')) || '').toLowerCase()
  if (taggedFault === 'delivery_provider' || taggedFault === 'buyer') {
    return false
  }
  const notesLower = String(dispute.resolution_notes || '').toLowerCase()
  if (
    notesLower.includes('attributed to: delivery_provider') ||
    notesLower.includes('attributed to: buyer')
  ) {
    return false
  }
  return true
}

const REPUTATION_CACHE_TTL_MS = 45_000
const REPUTATION_CACHE_MAX = 200
const sellerReputationCache = new Map<
  string,
  { data: SellerReputationReport; expiresAt: number }
>()

export function invalidateSellerReputationCache(sellerId?: string) {
  if (sellerId) {
    sellerReputationCache.delete(sellerId)
  } else {
    sellerReputationCache.clear()
  }
}

const SELLER_REPUTATION_AUDIT_ACTIONS = [
  'SELLER_UNABLE_TO_FULFIL',
  'seller_fulfilment_sla_breached',
  'seller_replied_product_enquiry',
  'seller_fulfilled_device_request',
  'post_payout_refund_clawback',
  'seller_storefront_profile',
  'seller_tier_override',
  'seller_tier_changed',
  'admin_resolved_dispute',
] as const

/**
 * Single authoritative 7-pillar reputation & tier calculation shared by BOTH
 * `computeSellerReputation(id)` (storefront, product page, Seller Hub) and
 * `computeSellerReputationsBatch(ids)` (/sellers directory) so every screen
 * always displays the exact same score, tier, rating, and verified sales count.
 */
function buildSellerReputationReport(params: {
  sellerId: string
  profile: Record<string, any> | null | undefined
  orders: Array<Record<string, any>>
  disputes: Array<Record<string, any>>
  enquiries: Array<Record<string, any>>
  sellerAuditEvents: Array<Record<string, any>>
  reviewAndReplyEvents: Array<Record<string, any>>
}): SellerReputationReport {
  const {
    sellerId,
    profile,
    orders: allOrders,
    disputes: allDisputes,
    enquiries: allEnquiries,
    sellerAuditEvents: auditList,
    reviewAndReplyEvents,
  } = params

  const isVerified = profile?.tech_trust_status === 'verified'

  const latestStorefrontEv = auditList.find(
    (e) => e.action === 'seller_storefront_profile' && e.actor_id === sellerId
  )
  const rawExt = (latestStorefrontEv?.metadata || {}) as Partial<SellerStorefrontExtendedProfile>
  const storefrontExtended: SellerStorefrontExtendedProfile = {
    specialisations: Array.isArray(rawExt.specialisations)
      ? rawExt.specialisations.map(String).filter(Boolean)
      : DEFAULT_STOREFRONT_EXTENDED.specialisations,
    generalArea: formatGeneralOperatingArea(rawExt.generalArea || profile?.district),
    areasServed:
      String(rawExt.areasServed || '').trim() ||
      DEFAULT_STOREFRONT_EXTENDED.areasServed,
    deliveryOptions:
      String(rawExt.deliveryOptions || '').trim() ||
      String(profile?.delivery_policy || '').trim() ||
      DEFAULT_STOREFRONT_EXTENDED.deliveryOptions,
    estimatedDeliveryTimeframe:
      String(rawExt.estimatedDeliveryTimeframe || '').trim() ||
      DEFAULT_STOREFRONT_EXTENDED.estimatedDeliveryTimeframe,
    pickupAvailable:
      typeof rawExt.pickupAvailable === 'boolean'
        ? rawExt.pickupAvailable
        : Boolean(
            String(profile?.pickup_policy || '').toLowerCase().includes('pickup')
          ),
    logisticsProvider:
      rawExt.logisticsProvider === 'external_courier' ||
      rawExt.logisticsProvider === 'both'
        ? rawExt.logisticsProvider
        : 'benchtech_logistics',
    deliveryConditions:
      String(rawExt.deliveryConditions || '').trim() ||
      String(profile?.pickup_policy || '').trim() ||
      DEFAULT_STOREFRONT_EXTENDED.deliveryConditions,
    supportHours:
      String(rawExt.supportHours || '').trim() ||
      DEFAULT_STOREFRONT_EXTENDED.supportHours,
  }

  const paidOrders = allOrders.filter(
    (o) =>
      o.payment_status === 'verified' ||
      o.order_status === 'completed' ||
      o.order_status === 'delivered' ||
      o.delivery_status === 'verified'
  )
  const verifiedDeliveriesList = allOrders.filter(
    (o) =>
      o.delivery_status === 'verified' ||
      o.order_status === 'delivered' ||
      o.order_status === 'completed'
  )
  const completedOrdersList = allOrders.filter(
    (o) =>
      o.order_status === 'completed' ||
      (o.delivery_status === 'verified' &&
        o.order_status !== 'refunded' &&
        o.order_status !== 'cancelled')
  )

  const sellerOrderIds = new Set(allOrders.map((o) => String(o.id)))
  const sellerDisputeIds = new Set(allDisputes.map((d) => String(d.id)))

  const sellerCancelledEvents = auditList.filter(
    (e) => e.action === 'SELLER_UNABLE_TO_FULFIL' && e.actor_id === sellerId
  )
  const slaBreachEvents = auditList.filter(
    (e) =>
      e.action === 'seller_fulfilment_sla_breached' &&
      (e.actor_id === sellerId ||
        e.target_id === sellerId ||
        sellerOrderIds.has(String(e.target_id || '')) ||
        String((e.metadata as Record<string, unknown> | null)?.seller_id || '') === sellerId)
  )
  const unresolvedClawbacks = auditList.filter(
    (e) =>
      e.action === 'post_payout_refund_clawback' &&
      e.result === 'recovery_pending' &&
      (e.target_id === sellerId ||
        sellerOrderIds.has(String(e.target_id || '')) ||
        String((e.metadata as Record<string, unknown> | null)?.seller_id || '') === sellerId)
  )

  const disputeFaultMap = new Map<string, string>()
  for (const ev of auditList) {
    if (
      ev.action === 'admin_resolved_dispute' &&
      ev.target_id &&
      sellerDisputeIds.has(String(ev.target_id))
    ) {
      const m = (ev.metadata || {}) as Record<string, unknown>
      if (m.fault_attribution) {
        disputeFaultMap.set(String(ev.target_id), String(m.fault_attribution))
      }
    }
  }

  const confirmedFaultDisputes = allDisputes.filter((d) => {
    const explicitFault = disputeFaultMap.get(String(d.id))
    if (explicitFault === 'delivery_provider' || explicitFault === 'buyer') {
      return false
    }
    return isSellerFaultDispute(d, disputeFaultMap)
  })

  const confirmedAccuracyFaults = confirmedFaultDisputes.filter((d) => {
    const r = String(d.reason || '').toLowerCase()
    return (
      r.includes('not_as_described') ||
      r.includes('spec') ||
      r.includes('wrong') ||
      r.includes('counterfeit') ||
      r.includes('fake') ||
      r.includes('missing') ||
      r.includes('defective')
    )
  })

  const sellerOrderMap = new Map(allOrders.map((o) => [String(o.id), o]))
  const replyMap = new Map<string, string>()
  const reviewMap = new Map<
    string,
    { rating: number; comment: string; createdAt: string }
  >()

  for (const ev of reviewAndReplyEvents || []) {
    const tid = ev.target_id ? String(ev.target_id) : ''
    if (!tid || !sellerOrderMap.has(tid)) continue
    const m = (ev.metadata || {}) as Record<string, unknown>
    if (ev.action === 'seller_review_reply' && !replyMap.has(tid)) {
      replyMap.set(tid, String(m.replyText || ''))
    } else if (ev.action === 'buyer_submitted_review' && !reviewMap.has(tid)) {
      reviewMap.set(tid, {
        rating: Math.max(1, Math.min(5, Number(m.rating || 5))),
        comment: String(m.comment || 'Verified purchase completed smoothly.'),
        createdAt: String(ev.created_at || new Date().toISOString()),
      })
    }
  }

  const verifiedReviews: SellerReviewSummaryItem[] = []
  for (const [orderId, rev] of reviewMap.entries()) {
    const ord = sellerOrderMap.get(orderId)
    if (!ord) continue
    const prod = Array.isArray(ord.product) ? ord.product[0] : ord.product
    const buyer = Array.isArray(ord.buyer) ? ord.buyer[0] : ord.buyer
    verifiedReviews.push({
      orderId,
      orderNumber: ord.order_number || orderId.slice(0, 8),
      productTitle: prod?.title || 'Hardware Device',
      buyerName: buyer?.full_name || 'Verified Buyer',
      rating: rev.rating,
      comment: rev.comment,
      createdAt: rev.createdAt,
      sellerReply: replyMap.get(orderId) || null,
    })
  }
  verifiedReviews.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  )

  const verifiedReviewCount = verifiedReviews.length
  const averageRating =
    verifiedReviewCount > 0
      ? Number(
          (
            verifiedReviews.reduce((s, r) => s + r.rating, 0) /
            verifiedReviewCount
          ).toFixed(2)
        )
      : null

  const completedOrders = completedOrdersList.length
  const totalPaidOrders = paidOrders.length
  const verifiedDeliveries = verifiedDeliveriesList.length
  const sellerCancelledOrders = sellerCancelledEvents.length
  const slaBreaches = slaBreachEvents.length
  const totalComplaintsReceived = allDisputes.length
  const confirmedSellerFaultDisputes = confirmedFaultDisputes.length
  const hasSufficientHistory = completedOrders >= 1

  const activeMonthsSet = new Set<string>()
  for (const o of completedOrdersList) {
    const dt = new Date(o.delivered_at || o.created_at)
    if (!Number.isNaN(dt.getTime())) {
      activeMonthsSet.add(`${dt.getFullYear()}-${dt.getMonth() + 1}`)
    }
  }
  const activeMonthsCount = activeMonthsSet.size

  // 1. Product Accuracy (22%)
  const accuracyBase = Math.max(verifiedDeliveries, 1)
  const productAccuracyPercent =
    verifiedDeliveries > 0
      ? clamp(((verifiedDeliveries - confirmedAccuracyFaults.length) / accuracyBase) * 100)
      : isVerified
      ? 80
      : 65

  // 2. Order Fulfilment (18%)
  const fulfilmentDenominator = completedOrders + sellerCancelledOrders
  const fulfilmentRatePercent =
    fulfilmentDenominator > 0
      ? clamp((completedOrders / fulfilmentDenominator) * 100)
      : isVerified
      ? 80
      : 65

  // 3. Delivery Performance (15%)
  const deliveryPerformancePercent =
    verifiedDeliveries > 0
      ? clamp(
          ((verifiedDeliveries - Math.min(verifiedDeliveries, slaBreaches)) /
            verifiedDeliveries) *
            100
        )
      : isVerified
      ? 80
      : 65

  // 4. Customer Satisfaction (18%) — Bayesian smoothed
  const satisfactionScore =
    verifiedReviewCount > 0
      ? clamp(
          (((verifiedReviews.reduce((s, r) => s + r.rating, 0) + 2 * 4.0) /
            (verifiedReviewCount + 2)) /
            5) *
            100
        )
      : completedOrders > 0
      ? 82
      : isVerified
      ? 75
      : 65

  // 5. Dispute Conduct (10%) — ONLY confirmed seller-fault disputes penalize!
  const confirmedFaultRatePercent =
    totalPaidOrders > 0
      ? Number(((confirmedSellerFaultDisputes / totalPaidOrders) * 100).toFixed(1))
      : 0
  const disputeConductScore =
    totalPaidOrders > 0
      ? clamp(100 - confirmedFaultRatePercent * 12 - unresolvedClawbacks.length * 25)
      : isVerified
      ? 85
      : 70

  // 6. Consistency Over Time (9%) — monotonic so completing a first sale never drops score
  const consistencyBase =
    completedOrders === 0 ? (isVerified ? 55 : 40) : isVerified ? 58 : 45
  const consistencyScore = clamp(
    Math.max(
      consistencyBase,
      Math.min(60, completedOrders * 2.5) + Math.min(40, activeMonthsCount * 14)
    )
  )

  // 7. Responsiveness (8%)
  const enquiryRepliesCount = auditList.filter(
    (e) =>
      e.actor_id === sellerId &&
      (e.action === 'seller_replied_product_enquiry' ||
        e.action === 'seller_fulfilled_device_request')
  ).length
  const totalEnquiriesCount = allEnquiries.length
  const repliedEnquiriesCount = allEnquiries.filter((e) => e.status !== 'new').length
  const responsivenessPercent =
    totalEnquiriesCount > 0
      ? clamp(
          (Math.min(
            totalEnquiriesCount,
            Math.max(repliedEnquiriesCount, enquiryRepliesCount)
          ) /
            totalEnquiriesCount) *
            100
        )
      : enquiryRepliesCount > 0
      ? 95
      : isVerified
      ? 80
      : 70

  const pillars: SellerReputationPillar[] = [
    {
      key: 'product_accuracy',
      label: 'Product Accuracy',
      score: productAccuracyPercent,
      weightPercent: 22,
      summary:
        verifiedDeliveries > 0
          ? `${verifiedDeliveries - confirmedAccuracyFaults.length} of ${verifiedDeliveries} verified deliveries matched listing specs`
          : 'Measured as buyers inspect delivered items against specs',
    },
    {
      key: 'order_fulfilment',
      label: 'Order Fulfilment',
      score: fulfilmentRatePercent,
      weightPercent: 18,
      summary:
        fulfilmentDenominator > 0
          ? `${completedOrders} fulfilled, ${sellerCancelledOrders} seller non-fulfilment cancellation${sellerCancelledOrders === 1 ? '' : 's'}`
          : 'Measured from confirmed and fulfilled paid orders',
    },
    {
      key: 'delivery_performance',
      label: 'Delivery Performance',
      score: deliveryPerformancePercent,
      weightPercent: 15,
      summary:
        verifiedDeliveries > 0
          ? `${slaBreaches} 24h dispatch SLA breach${slaBreaches === 1 ? '' : 'es'} across ${verifiedDeliveries} verified deliveries`
          : 'Tracks on-time 24h dispatch and OTP-verified handovers',
    },
    {
      key: 'customer_satisfaction',
      label: 'Customer Satisfaction',
      score: satisfactionScore,
      weightPercent: 18,
      summary:
        verifiedReviewCount > 0 && averageRating !== null
          ? `${averageRating}/5.0 average across ${verifiedReviewCount} verified buyer review${verifiedReviewCount === 1 ? '' : 's'}`
          : 'Verified purchase reviews appear after completed deliveries',
    },
    {
      key: 'dispute_conduct',
      label: 'Dispute Conduct',
      score: disputeConductScore,
      weightPercent: 10,
      summary:
        confirmedSellerFaultDisputes === 0
          ? `0 confirmed seller-fault disputes (${totalComplaintsReceived} total allegation${totalComplaintsReceived === 1 ? '' : 's'} logged)`
          : `${confirmedSellerFaultDisputes} confirmed seller-fault dispute${confirmedSellerFaultDisputes === 1 ? '' : 's'} (${confirmedFaultRatePercent}% fault rate)`,
    },
    {
      key: 'consistency',
      label: 'Consistency Over Time',
      score: consistencyScore,
      weightPercent: 9,
      summary:
        completedOrders > 0
          ? `${completedOrders} completed order${completedOrders === 1 ? '' : 's'} across ${activeMonthsCount} active month${activeMonthsCount === 1 ? '' : 's'}`
          : 'Builds over sustained clean selling months',
    },
    {
      key: 'responsiveness',
      label: 'Seller Responsiveness',
      score: responsivenessPercent,
      weightPercent: 8,
      summary:
        totalEnquiriesCount > 0
          ? `Replied to ${Math.min(totalEnquiriesCount, Math.max(repliedEnquiriesCount, enquiryRepliesCount))} of ${totalEnquiriesCount} buyer enquir${totalEnquiriesCount === 1 ? 'y' : 'ies'}`
          : 'Tracks timely replies to buyer questions and requests',
    },
  ]

  const weightedScore = pillars.reduce(
    (sum, p) => sum + (p.score * p.weightPercent) / 100,
    0
  )
  const rawScore = clamp(weightedScore)
  const score =
    completedOrders === 0
      ? Math.min(rawScore, isVerified ? 78 : 65)
      : completedOrders < 3
      ? Math.min(rawScore, 84)
      : rawScore

  const t3Req = SELLER_TIER_DEFINITIONS.T3.requirements
  const t2Req = SELLER_TIER_DEFINITIONS.T2.requirements

  const meetsT3 =
    isVerified &&
    unresolvedClawbacks.length === 0 &&
    score >= t3Req.minScore &&
    completedOrders >= t3Req.minCompletedOrders &&
    fulfilmentRatePercent >= t3Req.minFulfilmentRate &&
    productAccuracyPercent >= t3Req.minAccuracyRate &&
    deliveryPerformancePercent >= 95 &&
    confirmedFaultRatePercent <= t3Req.maxConfirmedFaultRate &&
    verifiedReviewCount >= t3Req.minVerifiedReviews &&
    (averageRating ?? 0) >= t3Req.minAvgRating &&
    activeMonthsCount >= t3Req.minActiveMonths

  const meetsT2 =
    isVerified &&
    unresolvedClawbacks.length === 0 &&
    score >= t2Req.minScore &&
    completedOrders >= t2Req.minCompletedOrders &&
    fulfilmentRatePercent >= t2Req.minFulfilmentRate &&
    productAccuracyPercent >= t2Req.minAccuracyRate &&
    confirmedFaultRatePercent <= t2Req.maxConfirmedFaultRate &&
    (verifiedReviewCount < t2Req.minVerifiedReviews ||
      (averageRating ?? 5) >= t2Req.minAvgRating)

  let tier: SellerTrustTier = meetsT3 ? 'T3' : meetsT2 ? 'T2' : 'T1'

  const latestTierOverride = auditList.find(
    (e) => e.action === 'seller_tier_override' && e.target_id === sellerId
  )
  const overrideMeta = (latestTierOverride?.metadata || null) as {
    tier?: string
    reason?: string
  } | null
  if (
    overrideMeta?.tier === 'T1' ||
    overrideMeta?.tier === 'T2' ||
    overrideMeta?.tier === 'T3'
  ) {
    tier = overrideMeta.tier
  }

  const tierDef = SELLER_TIER_DEFINITIONS[tier]

  const positiveIndicators: string[] = []
  const negativeIndicators: string[] = []
  const improvementAreas: string[] = []

  if (isVerified) {
    positiveIndicators.push('Completed BenchTech KYC/KYB identity & payout bank verification')
  } else {
    negativeIndicators.push('Seller verification is not yet approved')
    improvementAreas.push('Complete identity & bank verification in Seller Onboarding to qualify for T2/T3 tiers.')
  }

  if (completedOrders >= 15) {
    positiveIndicators.push(`${completedOrders} verified completed orders on BenchTech`)
  } else if (completedOrders > 0) {
    positiveIndicators.push(`${completedOrders} verified order${completedOrders === 1 ? '' : 's'} delivered smoothly`)
  }

  if (verifiedDeliveries > 0 && confirmedSellerFaultDisputes === 0) {
    positiveIndicators.push('Zero confirmed seller-fault disputes across delivered orders')
  }
  if (averageRating !== null && averageRating >= 4.5 && verifiedReviewCount >= 3) {
    positiveIndicators.push(`Strong ${averageRating}/5.0 rating from ${verifiedReviewCount} verified buyers`)
  }
  if (responsivenessPercent >= 90 && totalEnquiriesCount > 0) {
    positiveIndicators.push(`High buyer enquiry response rate (${responsivenessPercent}%)`)
  }

  if (confirmedSellerFaultDisputes > 0) {
    negativeIndicators.push(
      `${confirmedSellerFaultDisputes} confirmed seller-fault dispute${confirmedSellerFaultDisputes === 1 ? '' : 's'} (${confirmedFaultRatePercent}% fault rate)`
    )
    improvementAreas.push(
      'Double-check physical specs, battery health, and pre-dispatch photos before courier pickup to avoid mismatch disputes.'
    )
  }
  if (sellerCancelledOrders > 0) {
    negativeIndicators.push(
      `${sellerCancelledOrders} order${sellerCancelledOrders === 1 ? '' : 's'} cancelled as unable to fulfil`
    )
    improvementAreas.push(
      'Keep inventory stock counts updated in Seller Inventory so out-of-stock devices are paused before checkout.'
    )
  }
  if (slaBreaches > 0) {
    negativeIndicators.push(
      `${slaBreaches} paid order${slaBreaches === 1 ? '' : 's'} exceeded the 24-hour dispatch SLA`
    )
    improvementAreas.push(
      'Confirm stock availability and dispatch paid orders within 24 hours of Paystack confirmation.'
    )
  }
  if (unresolvedClawbacks.length > 0) {
    negativeIndicators.push(
      `${unresolvedClawbacks.length} pending post-payout refund recovery balance`
    )
    improvementAreas.push(
      'Settle pending post-payout recovery balances to restore T2/T3 eligibility.'
    )
  }
  if (completedOrders < t2Req.minCompletedOrders) {
    improvementAreas.push(
      `Complete ${t2Req.minCompletedOrders - completedOrders} more verified order${t2Req.minCompletedOrders - completedOrders === 1 ? '' : 's'} to meet T2 transaction history requirements.`
    )
  }
  if (!profile?.bio || String(profile.bio).trim().length < 40) {
    improvementAreas.push(
      'Add a detailed business description, specialisations, and delivery arrangements in My Storefront to build buyer confidence.'
    )
  }

  const nextTier =
    tier === 'T1'
      ? SELLER_TIER_DEFINITIONS.T2
      : tier === 'T2'
      ? SELLER_TIER_DEFINITIONS.T3
      : null

  const nextTierProgress: TierProgressMetric[] = nextTier
    ? [
        {
          label: 'Reputation Score',
          currentDisplay: `${score}/100`,
          targetDisplay: `${nextTier.requirements.minScore}/100`,
          met: score >= nextTier.requirements.minScore,
          progressPercent: clamp((score / nextTier.requirements.minScore) * 100),
        },
        {
          label: 'Completed Verified Orders',
          currentDisplay: `${completedOrders}`,
          targetDisplay: `${nextTier.requirements.minCompletedOrders}`,
          met: completedOrders >= nextTier.requirements.minCompletedOrders,
          progressPercent: clamp(
            (completedOrders / nextTier.requirements.minCompletedOrders) * 100
          ),
        },
        {
          label: 'Product Accuracy',
          currentDisplay: `${productAccuracyPercent}%`,
          targetDisplay: `≥ ${nextTier.requirements.minAccuracyRate}%`,
          met: productAccuracyPercent >= nextTier.requirements.minAccuracyRate,
          progressPercent: clamp(
            (productAccuracyPercent / nextTier.requirements.minAccuracyRate) * 100
          ),
        },
        {
          label: 'Order Fulfilment Rate',
          currentDisplay: `${fulfilmentRatePercent}%`,
          targetDisplay: `≥ ${nextTier.requirements.minFulfilmentRate}%`,
          met: fulfilmentRatePercent >= nextTier.requirements.minFulfilmentRate,
          progressPercent: clamp(
            (fulfilmentRatePercent / nextTier.requirements.minFulfilmentRate) * 100
          ),
        },
        {
          label: 'Confirmed Seller-Fault Dispute Rate',
          currentDisplay: `${confirmedFaultRatePercent}%`,
          targetDisplay: `≤ ${nextTier.requirements.maxConfirmedFaultRate}%`,
          met: confirmedFaultRatePercent <= nextTier.requirements.maxConfirmedFaultRate,
          progressPercent:
            confirmedFaultRatePercent <= nextTier.requirements.maxConfirmedFaultRate
              ? 100
              : clamp(
                  (nextTier.requirements.maxConfirmedFaultRate /
                    Math.max(confirmedFaultRatePercent, 1)) *
                    100
                ),
        },
        ...(nextTier.tier === 'T3'
          ? [
              {
                label: 'Verified Buyer Reviews',
                currentDisplay: `${verifiedReviewCount} (${averageRating ?? '—'}★)`,
                targetDisplay: `≥ ${nextTier.requirements.minVerifiedReviews} (≥ ${nextTier.requirements.minAvgRating}★)`,
                met:
                  verifiedReviewCount >= nextTier.requirements.minVerifiedReviews &&
                  (averageRating ?? 0) >= nextTier.requirements.minAvgRating,
                progressPercent: clamp(
                  (verifiedReviewCount / nextTier.requirements.minVerifiedReviews) * 100
                ),
              },
              {
                label: 'Consistent Selling Months',
                currentDisplay: `${activeMonthsCount} month${activeMonthsCount === 1 ? '' : 's'}`,
                targetDisplay: `≥ ${nextTier.requirements.minActiveMonths} months`,
                met: activeMonthsCount >= nextTier.requirements.minActiveMonths,
                progressPercent: clamp(
                  (activeMonthsCount / nextTier.requirements.minActiveMonths) * 100
                ),
              },
            ]
          : []),
      ]
    : []

  const tierHistory: Array<{ date: string; event: string; detail: string }> = []
  for (const ev of auditList) {
    if (
      (ev.action === 'seller_tier_override' || ev.action === 'seller_tier_changed') &&
      ev.target_id === sellerId
    ) {
      const m = (ev.metadata || {}) as Record<string, unknown>
      tierHistory.push({
        date: ev.created_at,
        event: `Tier Updated to ${String(m.tier || ev.result || tier)}`,
        detail: String(m.reason || 'Periodic marketplace performance review.'),
      })
    } else if (
      ev.action === 'post_payout_refund_clawback' &&
      (ev.target_id === sellerId ||
        sellerOrderIds.has(String(ev.target_id || '')) ||
        String((ev.metadata as Record<string, unknown> | null)?.seller_id || '') === sellerId)
    ) {
      const m = (ev.metadata || {}) as Record<string, unknown>
      tierHistory.push({
        date: ev.created_at,
        event: 'Post-Payout Refund Recovery Recorded',
        detail: `Order ${String(m.order_number || '')}: ₦${Number(m.clawback_amount || 0).toLocaleString()} recovery (${ev.result}).`,
      })
    }
  }
  if (tierHistory.length === 0) {
    tierHistory.push({
      date: profile?.created_at || new Date().toISOString(),
      event: `Assigned ${tierDef.fullLabel}`,
      detail:
        'Tiers are earned strictly from verified transaction performance—never from subscriptions or ad spend.',
    })
  }

  return {
    sellerId,
    score,
    hasSufficientHistory,
    tier,
    tierDef,
    isVerified,
    completedOrders,
    totalPaidOrders,
    verifiedDeliveries,
    sellerCancelledOrders,
    slaBreaches,
    totalComplaintsReceived,
    confirmedSellerFaultDisputes,
    confirmedFaultRatePercent,
    averageRating,
    verifiedReviewCount,
    fulfilmentRatePercent,
    productAccuracyPercent,
    deliveryPerformancePercent,
    responsivenessPercent,
    activeMonthsCount,
    unresolvedClawbacksCount: unresolvedClawbacks.length,
    pillars,
    positiveIndicators,
    negativeIndicators,
    improvementAreas,
    nextTier,
    nextTierProgress,
    tierHistory,
    verifiedReviews,
    storefrontExtended,
  }
}

function storeReputationInCache(sellerId: string, report: SellerReputationReport) {
  if (sellerReputationCache.size >= REPUTATION_CACHE_MAX) {
    const oldestKey = sellerReputationCache.keys().next().value
    if (oldestKey) sellerReputationCache.delete(oldestKey)
  }
  sellerReputationCache.set(sellerId, {
    data: report,
    expiresAt: Date.now() + REPUTATION_CACHE_TTL_MS,
  })
}

/**
 * Computes a seller's full, data-backed Reputation Score (0–100), earned T1/T2/T3 Tier,
 * 7 performance pillars, verified reviews, tier progression checklist, and extended storefront metadata.
 *
 * Subscriptions (Pro/Pro Max), ad spend, and registration age NEVER grant higher tiers.
 * Uses a 45s bounded in-memory cache for fast storefront/dashboard reads; pass `{ bypassCache: true }`
 * on authoritative financial settlement paths.
 */
export async function computeSellerReputation(
  sellerId: string,
  options?: { bypassCache?: boolean }
): Promise<SellerReputationReport> {
  if (!options?.bypassCache) {
    const hit = sellerReputationCache.get(sellerId)
    if (hit && hit.expiresAt > Date.now()) {
      return hit.data
    }
  }

  const adminDb = getAdminDb()

  const [
    { data: profile },
    { data: orders },
    { data: disputes },
    { data: enquiries },
    { data: sellerAuditEvents },
    { data: reviewAndReplyEvents },
  ] = await Promise.all([
    adminDb
      .from('profiles')
      .select(
        'id, full_name, business_name, tech_trust_status, verification_state, district, bio, delivery_policy, pickup_policy, created_at, trust_score'
      )
      .eq('id', sellerId)
      .maybeSingle(),
    adminDb
      .from('orders')
      .select(
        'id, order_number, created_at, delivered_at, delivery_status, order_status, payment_status, payout_status, dispute_status, product:products(title), buyer:profiles!orders_buyer_id_fkey(full_name)'
      )
      .eq('seller_id', sellerId)
      .order('created_at', { ascending: false })
      .limit(500),
    adminDb
      .from('disputes')
      .select(
        'id, order_id, reason, status, resolution, resolution_notes, created_at, resolved_at'
      )
      .eq('seller_id', sellerId)
      .order('created_at', { ascending: false })
      .limit(200),
    adminDb
      .from('enquiries')
      .select('id, status, created_at')
      .eq('seller_id', sellerId)
      .limit(200),
    adminDb
      .from('audit_events')
      .select('id, actor_id, action, target_id, result, metadata, created_at')
      .in('action', [...SELLER_REPUTATION_AUDIT_ACTIONS])
      .order('created_at', { ascending: false })
      .limit(1000),
    adminDb
      .from('audit_events')
      .select('target_id, action, metadata, created_at')
      .in('action', ['buyer_submitted_review', 'seller_review_reply'])
      .order('created_at', { ascending: false })
      .limit(1000),
  ])

  const report = buildSellerReputationReport({
    sellerId,
    profile,
    orders: orders || [],
    disputes: disputes || [],
    enquiries: enquiries || [],
    sellerAuditEvents: sellerAuditEvents || [],
    reviewAndReplyEvents: reviewAndReplyEvents || [],
  })

  storeReputationInCache(sellerId, report)
  return report
}

/**
 * Batched computation for directory listings (/sellers) without N+1 queries.
 * Runs the EXACT SAME 7-pillar `buildSellerReputationReport` formula as `computeSellerReputation`
 * and warms the per-seller cache so entering any storefront displays the identical score & tier.
 */
export async function computeSellerReputationsBatch(
  sellerIds: string[]
): Promise<
  Map<
    string,
    {
      score: number
      tier: SellerTrustTier
      tierLabel: string
      completedOrders: number
      hasSufficientHistory: boolean
      averageRating: number | null
      verifiedReviewCount: number
      specialisations: string[]
      generalArea: string
    }
  >
> {
  const result = new Map<
    string,
    {
      score: number
      tier: SellerTrustTier
      tierLabel: string
      completedOrders: number
      hasSufficientHistory: boolean
      averageRating: number | null
      verifiedReviewCount: number
      specialisations: string[]
      generalArea: string
    }
  >()
  const uniqueIds = Array.from(new Set(sellerIds.filter(Boolean)))
  if (uniqueIds.length === 0) return result

  const now = Date.now()
  const missingIds: string[] = []

  for (const sid of uniqueIds) {
    const hit = sellerReputationCache.get(sid)
    if (hit && hit.expiresAt > now) {
      const r = hit.data
      result.set(sid, {
        score: r.score,
        tier: r.tier,
        tierLabel: r.tierDef.fullLabel,
        completedOrders: r.completedOrders,
        hasSufficientHistory: r.hasSufficientHistory,
        averageRating: r.averageRating,
        verifiedReviewCount: r.verifiedReviewCount,
        specialisations: r.storefrontExtended.specialisations,
        generalArea: r.storefrontExtended.generalArea,
      })
    } else {
      missingIds.push(sid)
    }
  }

  if (missingIds.length === 0) return result

  const adminDb = getAdminDb()
  const [
    { data: profiles },
    { data: orders },
    { data: disputes },
    { data: enquiries },
    { data: sellerAuditEvents },
    { data: reviewAndReplyEvents },
  ] = await Promise.all([
    adminDb
      .from('profiles')
      .select(
        'id, full_name, business_name, tech_trust_status, verification_state, district, bio, delivery_policy, pickup_policy, created_at, trust_score'
      )
      .in('id', missingIds),
    adminDb
      .from('orders')
      .select(
        'id, seller_id, order_number, created_at, delivered_at, delivery_status, order_status, payment_status, payout_status, dispute_status, product:products(title), buyer:profiles!orders_buyer_id_fkey(full_name)'
      )
      .in('seller_id', missingIds)
      .order('created_at', { ascending: false })
      .limit(2000),
    adminDb
      .from('disputes')
      .select(
        'id, seller_id, order_id, reason, status, resolution, resolution_notes, created_at, resolved_at'
      )
      .in('seller_id', missingIds)
      .order('created_at', { ascending: false })
      .limit(500),
    adminDb
      .from('enquiries')
      .select('id, seller_id, status, created_at')
      .in('seller_id', missingIds)
      .limit(1000),
    adminDb
      .from('audit_events')
      .select('id, actor_id, action, target_id, result, metadata, created_at')
      .in('action', [...SELLER_REPUTATION_AUDIT_ACTIONS])
      .order('created_at', { ascending: false })
      .limit(1000),
    adminDb
      .from('audit_events')
      .select('target_id, action, metadata, created_at')
      .in('action', ['buyer_submitted_review', 'seller_review_reply'])
      .order('created_at', { ascending: false })
      .limit(1000),
  ])

  const profMap = new Map((profiles || []).map((p) => [p.id, p]))
  const ordersBySeller = new Map<string, Array<Record<string, any>>>()
  for (const o of orders || []) {
    if (!o.seller_id) continue
    const arr = ordersBySeller.get(o.seller_id) || []
    arr.push(o)
    ordersBySeller.set(o.seller_id, arr)
  }

  const disputesBySeller = new Map<string, Array<Record<string, any>>>()
  for (const d of disputes || []) {
    if (!d.seller_id) continue
    const arr = disputesBySeller.get(d.seller_id) || []
    arr.push(d)
    disputesBySeller.set(d.seller_id, arr)
  }

  const enquiriesBySeller = new Map<string, Array<Record<string, any>>>()
  for (const e of enquiries || []) {
    if (!e.seller_id) continue
    const arr = enquiriesBySeller.get(e.seller_id) || []
    arr.push(e)
    enquiriesBySeller.set(e.seller_id, arr)
  }

  for (const sid of missingIds) {
    const report = buildSellerReputationReport({
      sellerId: sid,
      profile: profMap.get(sid) || null,
      orders: ordersBySeller.get(sid) || [],
      disputes: disputesBySeller.get(sid) || [],
      enquiries: enquiriesBySeller.get(sid) || [],
      sellerAuditEvents: sellerAuditEvents || [],
      reviewAndReplyEvents: reviewAndReplyEvents || [],
    })

    storeReputationInCache(sid, report)
    result.set(sid, {
      score: report.score,
      tier: report.tier,
      tierLabel: report.tierDef.fullLabel,
      completedOrders: report.completedOrders,
      hasSufficientHistory: report.hasSufficientHistory,
      averageRating: report.averageRating,
      verifiedReviewCount: report.verifiedReviewCount,
      specialisations: report.storefrontExtended.specialisations,
      generalArea: report.storefrontExtended.generalArea,
    })
  }

  return result
}

/**
 * Privacy-safe Buyer Reputation summary visible ONLY to sellers handling that buyer's order/enquiry.
 * NEVER exposes private complaints, sensitive personal details, or internal fraud/risk indicators.
 */
export async function computeBuyerReputationsBatch(
  buyerIds: string[]
): Promise<Map<string, BuyerReputationProfile>> {
  const result = new Map<string, BuyerReputationProfile>()
  const uniqueIds = Array.from(new Set(buyerIds.filter(Boolean)))
  if (uniqueIds.length === 0) return result

  const adminDb = getAdminDb()
  const [{ data: profiles }, { data: orders }] = await Promise.all([
    adminDb
      .from('profiles')
      .select('id, full_name, email, phone, created_at')
      .in('id', uniqueIds),
    adminDb
      .from('orders')
      .select('id, buyer_id, payment_status, delivery_status, order_status')
      .in('buyer_id', uniqueIds)
      .limit(1000),
  ])

  const ordersByBuyer = new Map<string, typeof orders>()
  for (const o of orders || []) {
    if (!o.buyer_id) continue
    const arr = ordersByBuyer.get(o.buyer_id) || []
    arr.push(o)
    ordersByBuyer.set(o.buyer_id, arr)
  }

  for (const prof of profiles || []) {
    const bOrders = ordersByBuyer.get(prof.id) || []
    const paid = bOrders.filter(
      (o) =>
        o.payment_status === 'verified' ||
        o.delivery_status === 'verified' ||
        o.order_status === 'completed'
    )
    const completed = paid.filter(
      (o) =>
        o.delivery_status === 'verified' || o.order_status === 'completed'
    )

    const completionRate =
      paid.length > 0 ? clamp((completed.length / paid.length) * 100) : 100
    const accountVerified = Boolean(prof.email && (prof.full_name || prof.phone))
    const memberSinceYear = prof.created_at
      ? new Date(prof.created_at).getFullYear()
      : 2026

    const reliabilityTier: BuyerReputationProfile['reliabilityTier'] =
      completed.length >= 5 && completionRate >= 90
        ? 'Trusted Buyer'
        : completed.length >= 1
        ? 'Verified Buyer'
        : 'New Buyer'

    const reliabilitySummary =
      completed.length >= 5
        ? `${completed.length} verified completed purchases (${completionRate}% completion rate)`
        : completed.length >= 1
        ? `${completed.length} verified purchase${completed.length === 1 ? '' : 's'} completed on BenchTech`
        : 'New verified buyer account'

    result.set(prof.id, {
      buyerId: prof.id,
      displayName: prof.full_name || 'BenchTech Buyer',
      accountVerified,
      completedPurchases: completed.length,
      totalPaidOrders: paid.length,
      completionRatePercent: completionRate,
      memberSinceYear,
      reliabilityTier,
      reliabilitySummary,
    })
  }

  return result
}
