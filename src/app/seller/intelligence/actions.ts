'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import {
  getAdminDb,
  stripSensitiveSpecs,
  isProMaxSellerProfile,
  isProSellerProfile,
} from '@/lib/supabase/admin'
import { getPlatformPolicyConfig } from '@/lib/platformSettings'

export interface SellerProductRecord {
  id: string
  seller_id: string
  title: string
  description?: string | null
  category?: string | null
  brand?: string | null
  condition?: string | null
  price: number
  stock_quantity?: number | null
  stock?: number | null
  status?: string | null
  images?: string[] | null
  specs?: Record<string, unknown> | null
  views_count?: number | null
  created_at: string
  updated_at?: string | null
}

export interface CostModelRecord {
  productId: string
  purchaseCost: number
  sellerLogistics: number
  packagingCost: number
  adSpend: number
  otherCost: number
  minMarginPercent: number
  updatedAt: string
}

export interface PriceAlertRule {
  id: string
  productId: string
  productTitle: string
  alertType: 'competitor_drop' | 'median_shift' | 'range_breach' | 'outlier_review'
  thresholdPercent: number
  minPreferredPrice?: number | null
  maxPreferredPrice?: number | null
  frequency: 'instant' | 'daily' | 'weekly'
  createdAt: string
}

export interface DemandWatchItem {
  id: string
  label: string
  category: string
  keyword: string
  alertTrigger: 'interest_spike' | 'low_supply' | 'enquiries_up'
  frequency: 'daily' | 'weekly'
  createdAt: string
}

export interface ListingAbTest {
  id: string
  productId: string
  productTitle: string
  variableType: 'title' | 'main_image'
  variantA: string
  variantB: string
  baselineViews: number
  status: 'running' | 'approved_b' | 'kept_a' | 'stopped'
  createdAt: string
  resolvedAt?: string | null
}

export interface ComparableMatchResult {
  productId: string
  comparableCount: number
  sufficientData: boolean
  lowestPrice: number | null
  medianPrice: number | null
  averagePrice: number | null
  highestPrice: number | null
  position: 'below_median' | 'near_median' | 'above_median' | 'insufficient_data'
  deltaFromMedianPercent: number | null
  outlierDetected: boolean
  freshnessTimestamp: string | null
  competitors: Array<{
    id: string
    title: string
    price: number
    condition: string
    stockSignal: 'in_stock' | 'low_stock' | 'out_of_stock' | 'unknown'
    stockQuantity: number | null
    sellerName: string
    updatedAt: string | null
  }>
}

export interface CompletenessIssue {
  field: string
  severity: 'critical' | 'high' | 'medium'
  reason: string
}

export interface ListingQualityAssessment {
  productId: string
  categoryGroup: string
  score: number
  issues: CompletenessIssue[]
  presentFields: string[]
  imageCount: number
  duplicateImageUrls: boolean
  recommendedAngles: string[]
  suggestedTitle: string
  suggestedDescription: string
  hasImprovement: boolean
}

export interface FunnelDiagnosis {
  productId: string
  observedFacts: {
    impressions: number
    clicks: number
    views: number
    enquiries: number
    orders: number
  }
  patternLabel: string
  possibleInvestigations: string[]
  confidence: 'low' | 'medium' | 'high'
}

export interface DemandTrendItem {
  key: string
  label: string
  category: string
  recentSignals: number
  priorSignals: number
  growthPercent: number | null
  views: number
  enquiries: number
  requests: number
  orders: number
  comparableListings: number
  availableUnits: number
  opportunityScore: number
  confidence: 'low' | 'medium' | 'high'
  factorBreakdown: {
    demandVolume: number
    growthMomentum: number
    supplyGap: number
  }
  medianPrice: number | null
}

export interface UnifiedRecommendation {
  id: string
  module: 'pricing' | 'demand' | 'listing'
  priority: 'high' | 'medium' | 'low'
  title: string
  explanation: string
  evidence: string
  sampleSize: number
  confidence: 'low' | 'medium' | 'high'
  actionHref: string
  actionLabel: string
}

async function getAuthedSeller() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) throw new Error('Authentication required.')
  const adminDb = getAdminDb()
  const { data: profile } = await adminDb
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle()
  return { user, profile, adminDb }
}

function normalizeConditionBucket(raw?: string | null): string {
  const c = (raw || '').toLowerCase().trim()
  if (c.includes('new') || c === 'sealed') return 'brand_new'
  if (c.includes('refurb')) return 'refurbished'
  if (c.includes('open')) return 'open_box'
  return 'used'
}

function tokenizeTitle(title: string): string[] {
  const stopWords = new Set([
    'with',
    'and',
    'for',
    'the',
    'new',
    'used',
    'uk',
    'us',
    'clean',
    'direct',
    'grade',
    'abuja',
    'lagos',
    'nigeria',
    'laptop',
    'phone',
    'pro',
  ])
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !stopWords.has(w))
}

function median(values: number[]): number | null {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 0
    ? Math.round((sorted[mid - 1] + sorted[mid]) / 2)
    : sorted[mid]
}

function evaluateComparableListings(
  product: SellerProductRecord,
  marketProducts: Array<SellerProductRecord & { seller_name?: string }>
): ComparableMatchResult {
  const targetCond = normalizeConditionBucket(product.condition)
  const targetCat = (product.category || '').toLowerCase().trim()
  const targetBrand = (product.brand || '').toLowerCase().trim()
  const targetTokens = new Set(tokenizeTitle(product.title))

  const matches = marketProducts.filter((candidate) => {
    if (candidate.id === product.id || candidate.seller_id === product.seller_id) {
      return false
    }
    if (candidate.status !== 'published') return false
    // Safeguard: NEVER compare brand new products with used/refurbished products!
    if (normalizeConditionBucket(candidate.condition) !== targetCond) return false
    if (targetCat && (candidate.category || '').toLowerCase().trim() !== targetCat) {
      return false
    }

    const candBrand = (candidate.brand || '').toLowerCase().trim()
    if (targetBrand && candBrand && targetBrand !== candBrand) return false

    const candTokens = tokenizeTitle(candidate.title)
    const overlap = candTokens.filter((t) => targetTokens.has(t)).length
    return overlap >= 1 || (targetBrand !== '' && candBrand === targetBrand)
  })

  const prices = matches
    .map((m) => Number(m.price || 0))
    .filter((p) => p > 0)
  const med = median(prices)
  const low = prices.length > 0 ? Math.min(...prices) : null
  const high = prices.length > 0 ? Math.max(...prices) : null
  const avg =
    prices.length > 0
      ? Math.round(prices.reduce((s, v) => s + v, 0) / prices.length)
      : null

  const sufficientData = prices.length >= 2 && med !== null && med > 0
  const deltaFromMedianPercent =
    sufficientData && med
      ? Math.round(((Number(product.price) - med) / med) * 100)
      : null

  let position: ComparableMatchResult['position'] = 'insufficient_data'
  if (sufficientData && deltaFromMedianPercent !== null) {
    if (deltaFromMedianPercent <= -6) position = 'below_median'
    else if (deltaFromMedianPercent >= 6) position = 'above_median'
    else position = 'near_median'
  }

  const outlierDetected =
    sufficientData && low !== null && high !== null && med !== null
      ? low < med * 0.65 || high > med * 1.45
      : false

  const latestUpdate = matches
    .map((m) => m.updated_at || m.created_at)
    .filter(Boolean)
    .sort()
    .reverse()[0] || null

  return {
    productId: product.id,
    comparableCount: matches.length,
    sufficientData,
    lowestPrice: low,
    medianPrice: med,
    averagePrice: avg,
    highestPrice: high,
    position,
    deltaFromMedianPercent,
    outlierDetected,
    freshnessTimestamp: latestUpdate,
    competitors: matches.slice(0, 8).map((m) => {
      const qty =
        m.stock_quantity !== null && m.stock_quantity !== undefined
          ? Number(m.stock_quantity)
          : m.stock !== null && m.stock !== undefined
          ? Number(m.stock)
          : null
      const stockSignal: 'in_stock' | 'low_stock' | 'out_of_stock' | 'unknown' =
        qty === null
          ? 'unknown'
          : qty <= 0
          ? 'out_of_stock'
          : qty <= 2
          ? 'low_stock'
          : 'in_stock'

      return {
        id: m.id,
        title: m.title,
        price: Number(m.price || 0),
        condition: normalizeConditionBucket(m.condition).replace('_', ' '),
        stockSignal,
        stockQuantity: qty,
        sellerName: m.seller_name || 'Verified Seller',
        updatedAt: m.updated_at || m.created_at || null,
      }
    }),
  }
}

function evaluateListingQuality(
  product: SellerProductRecord
): ListingQualityAssessment {
  const cat = (product.category || 'General').toLowerCase()
  const specs = stripSensitiveSpecs(product.specs || {}) as Record<string, unknown>
  const specText = JSON.stringify(specs).toLowerCase()
  const titleAndDesc = `${product.title || ''} ${product.description || ''}`.toLowerCase()
  const images = Array.isArray(product.images) ? product.images.filter(Boolean) : []
  const uniqueImages = new Set(images)

  let categoryGroup = 'General Hardware'
  let rules: Array<{
    key: string
    label: string
    severity: 'critical' | 'high' | 'medium'
    reason: string
    check: () => boolean
  }> = []
  let recommendedAngles = ['Front view', 'Ports / connectors view', 'Label or model plate']

  const hasSpec = (...keys: string[]) =>
    keys.some(
      (k) =>
        Boolean(specs[k]) ||
        specText.includes(k.toLowerCase()) ||
        titleAndDesc.includes(k.toLowerCase())
    )

  if (cat.includes('laptop')) {
    categoryGroup = 'Laptops'
    recommendedAngles = [
      'Open laptop screen & keyboard',
      'Left & right ports close-up',
      'Closed lid & bottom chassis',
      'Charger / accessories included',
    ]
    rules = [
      {
        key: 'processor',
        label: 'Processor (CPU)',
        severity: 'critical',
        reason: 'Required for Build My Setup matching and buyer performance filtering.',
        check: () =>
          hasSpec('processor', 'cpu', 'intel', 'ryzen', 'apple m1', 'apple m2', 'apple m3', 'apple m4', 'core i'),
      },
      {
        key: 'ram',
        label: 'RAM Capacity',
        severity: 'critical',
        reason: 'Buyers filter laptops heavily by 8GB / 16GB / 32GB memory.',
        check: () => hasSpec('ram', '8gb', '16gb', '32gb', '64gb'),
      },
      {
        key: 'storage',
        label: 'Storage (SSD/NVMe)',
        severity: 'critical',
        reason: 'Storage capacity is essential for accurate price comparisons.',
        check: () => hasSpec('storage', 'ssd', 'nvme', '256gb', '512gb', '1tb', '2tb'),
      },
      {
        key: 'gpu',
        label: 'Graphics (GPU)',
        severity: 'high',
        reason: 'Critical for gaming, video editing, and 3D buyers comparing performance.',
        check: () =>
          hasSpec('gpu', 'graphics', 'rtx', 'gtx', 'radeon', 'iris', 'uhd', 'integrated', 'apple'),
      },
      {
        key: 'display',
        label: 'Display Size & Panel',
        severity: 'high',
        reason: 'Helps buyers verify portability, resolution, and refresh rate.',
        check: () => hasSpec('display', 'screen', '13', '14', '15', '16', 'oled', 'fhd', '4k'),
      },
      {
        key: 'warranty',
        label: 'Warranty & Battery Info',
        severity: 'medium',
        reason: 'Increases buyer trust and reduces pre-purchase enquiry friction.',
        check: () => hasSpec('warranty', 'battery'),
      },
    ]
  } else if (cat.includes('phone') || cat.includes('smartphone') || cat.includes('mobile')) {
    categoryGroup = 'Smartphones'
    recommendedAngles = [
      'Front screen illuminated',
      'Rear camera module',
      'Side rails & charging port',
      'Box / accessories view',
    ]
    rules = [
      {
        key: 'storage',
        label: 'Storage Capacity',
        severity: 'critical',
        reason: 'Smartphone pricing varies sharply across 128GB / 256GB / 512GB variants.',
        check: () => hasSpec('storage', '64gb', '128gb', '256gb', '512gb', '1tb'),
      },
      {
        key: 'battery_health',
        label: 'Battery Health / Condition',
        severity: 'high',
        reason: 'Key trust factor for used and refurbished phones in Abuja.',
        check: () => hasSpec('battery', 'mah', 'health'),
      },
      {
        key: 'sim_network',
        label: 'SIM & Network (5G/eSIM/Physical)',
        severity: 'high',
        reason: 'Prevents post-delivery disputes about carrier lock or SIM type.',
        check: () => hasSpec('sim', 'esim', '5g', 'unlocked', 'network'),
      },
      {
        key: 'warranty',
        label: 'Warranty Terms',
        severity: 'medium',
        reason: 'Clarifies seller coverage beyond platform buyer protection.',
        check: () => hasSpec('warranty'),
      },
    ]
  } else if (cat.includes('monitor') || cat.includes('display')) {
    categoryGroup = 'Monitors'
    recommendedAngles = ['Front display powered on', 'Rear VESA & ports (HDMI/DP/USB-C)', 'Stand adjustment angle']
    rules = [
      {
        key: 'screen_size',
        label: 'Screen Size (Inches)',
        severity: 'critical',
        reason: 'Primary filter for desk fit and comparison.',
        check: () => hasSpec('display', 'size', '24', '27', '32', '34', 'inch'),
      },
      {
        key: 'resolution_refresh',
        label: 'Resolution & Refresh Rate',
        severity: 'critical',
        reason: 'Separates office 60Hz panels from 144Hz+ gaming or 4K creator displays.',
        check: () => hasSpec('resolution', 'refresh', 'hz', '1080p', '1440p', '4k', 'qhd'),
      },
      {
        key: 'ports',
        label: 'Input Ports (HDMI/DP/USB-C)',
        severity: 'high',
        reason: 'Required for compatibility checks with laptops and GPUs.',
        check: () => hasSpec('hdmi', 'displayport', 'usb-c', 'ports'),
      },
    ]
  } else if (cat.includes('router') || cat.includes('network')) {
    categoryGroup = 'Routers & Networking'
    recommendedAngles = ['Front LED indicators', 'Rear Ethernet & WAN ports', 'Antenna / mesh unit view']
    rules = [
      {
        key: 'wifi_standard',
        label: 'Wi-Fi Standard (Wi-Fi 6 / 6E / 7)',
        severity: 'critical',
        reason: 'Core specification buyers compare for speed and range.',
        check: () => hasSpec('wifi', 'wi-fi', 'ax', 'be', 'mesh', '5g'),
      },
      {
        key: 'ports',
        label: 'Ethernet Ports & Speed',
        severity: 'high',
        reason: 'Important for studio, office, and gaming setups.',
        check: () => hasSpec('ethernet', 'lan', 'wan', 'gigabit', 'gbps', 'mbps'),
      },
    ]
  } else {
    rules = [
      {
        key: 'brand',
        label: 'Brand / Manufacturer',
        severity: 'critical',
        reason: 'Improves search discovery and comparable product matching.',
        check: () => Boolean(product.brand && product.brand.trim().length >= 2),
      },
      {
        key: 'description',
        label: 'Detailed Hardware Description',
        severity: 'high',
        reason: 'Listings under 60 characters receive fewer buyer enquiries.',
        check: () => Boolean(product.description && product.description.trim().length >= 60),
      },
      {
        key: 'warranty',
        label: 'Warranty Information',
        severity: 'medium',
        reason: 'Clarifies post-purchase support expectations.',
        check: () => hasSpec('warranty'),
      },
    ]
  }

  // Common universal checks
  const issues: CompletenessIssue[] = []
  const presentFields: string[] = []

  if (!product.brand || product.brand.trim().length < 2) {
    issues.push({
      field: 'Brand',
      severity: 'high',
      reason: 'Missing brand hurts search matching and comparable pricing.',
    })
  } else {
    presentFields.push(`Brand: ${product.brand}`)
  }

  if (!product.condition) {
    issues.push({
      field: 'Condition',
      severity: 'critical',
      reason: 'Condition is mandatory so buyers know whether item is New, Used, or Refurbished.',
    })
  } else {
    presentFields.push(`Condition: ${product.condition.replace(/_/g, ' ')}`)
  }

  if (images.length < 3) {
    issues.push({
      field: 'Product Images',
      severity: images.length === 0 ? 'critical' : 'high',
      reason: `Only ${images.length} photo(s) uploaded. Upload at least 3 clear angles (${recommendedAngles.slice(0, 3).join(', ')}).`,
    })
  } else {
    presentFields.push(`${images.length} Photos`)
  }

  const duplicateImageUrls = uniqueImages.size < images.length
  if (duplicateImageUrls) {
    issues.push({
      field: 'Duplicate Photos',
      severity: 'medium',
      reason: 'Duplicate image URLs detected. Replace duplicates with distinct product angles.',
    })
  }

  if (!product.description || product.description.trim().length < 60) {
    issues.push({
      field: 'Product Description',
      severity: 'high',
      reason: 'Short description leaves buyers unsure about exact condition and included accessories.',
    })
  } else {
    presentFields.push('Detailed Description')
  }

  for (const r of rules) {
    if (r.check()) {
      presentFields.push(r.label)
    } else {
      issues.push({
        field: r.label,
        severity: r.severity,
        reason: r.reason,
      })
    }
  }

  const totalChecks = rules.length + 4
  const penalty = issues.reduce(
    (sum, i) => sum + (i.severity === 'critical' ? 16 : i.severity === 'high' ? 10 : 5),
    0
  )
  const score = Math.max(15, Math.min(100, 100 - penalty))

  // Build seller-verified structured title & description (STRICTLY from verified product attributes — ZERO fabricated specs!)
  const verifiedSpecParts = [
    specs.processor ? String(specs.processor) : '',
    specs.ram ? String(specs.ram) : '',
    specs.storage ? String(specs.storage) : '',
    specs.gpu ? String(specs.gpu) : '',
  ].filter(Boolean)

  const baseTitle = product.title.trim()
  const missingTitleSpecs = verifiedSpecParts.filter(
    (p) => !baseTitle.toLowerCase().includes(p.toLowerCase())
  )
  const brandPrefix =
    product.brand && !baseTitle.toLowerCase().includes(product.brand.toLowerCase())
      ? `${product.brand.trim()} `
      : ''

  const suggestedTitle = `${brandPrefix}${baseTitle}${
    missingTitleSpecs.length > 0 ? ` (${missingTitleSpecs.slice(0, 3).join(' / ')})` : ''
  }`.slice(0, 120)

  const specLines = Object.entries(specs)
    .filter(([, v]) => v !== null && v !== undefined && String(v).trim() !== '')
    .map(([k, v]) => `- ${k.replace(/_/g, ' ').toUpperCase()}: ${String(v)}`)

  const condText = (product.condition || 'Used').replace(/_/g, ' ')
  const cleanExistingDesc = (product.description || '').trim()
  const suggestedDescription = [
    cleanExistingDesc ||
      `${brandPrefix}${baseTitle} available in ${condText} condition.`,
    specLines.length > 0 ? `\nVerified Specifications:\n${specLines.join('\n')}` : '',
    `\nCondition: ${condText}\nFulfillment: Available via BenchTech Protected Payment & Abuja Verified Delivery.`,
  ]
    .filter(Boolean)
    .join('\n')

  const hasImprovement =
    suggestedTitle !== baseTitle ||
    (cleanExistingDesc.length < 80 && suggestedDescription.length > cleanExistingDesc.length + 20)

  return {
    productId: product.id,
    categoryGroup,
    score: totalChecks > 0 ? score : 50,
    issues,
    presentFields,
    imageCount: images.length,
    duplicateImageUrls,
    recommendedAngles,
    suggestedTitle,
    suggestedDescription,
    hasImprovement,
  }
}

export async function getSellerIntelligenceSnapshot() {
  const { user, profile, adminDb } = await getAuthedSeller()
  const policy = await getPlatformPolicyConfig()

  const nowMs = Date.now()
  const fourteenDaysAgo = new Date(nowMs - 14 * 86400000).toISOString()
  const twentyEightDaysAgo = new Date(nowMs - 28 * 86400000).toISOString()

  const [
    { data: myProductsRaw },
    { data: marketProductsRaw },
    { data: marketOrdersRaw },
    { data: marketEnquiriesRaw },
    { data: buyingRequestsRaw },
    { data: adEventsRaw },
    { data: sellerEventsRaw },
  ] = await Promise.all([
    adminDb
      .from('products')
      .select('*')
      .eq('seller_id', user.id)
      .order('created_at', { ascending: false })
      .limit(120),
    adminDb
      .from('products')
      .select(
        'id, seller_id, title, category, brand, condition, price, status, views, specs, created_at, updated_at, seller:profiles!products_seller_id_fkey(business_name, full_name)'
      )
      .eq('status', 'published')
      .order('updated_at', { ascending: false })
      .limit(350),
    adminDb
      .from('orders')
      .select('id, product_id, seller_id, order_status, total_amount, created_at')
      .gte('created_at', twentyEightDaysAgo)
      .neq('order_status', 'cancelled')
      .neq('order_status', 'refunded')
      .limit(400),
    adminDb
      .from('enquiries')
      .select('id, product_id, seller_id, created_at')
      .gte('created_at', twentyEightDaysAgo)
      .limit(400),
    adminDb
      .from('buying_requests')
      .select('id, product_id, created_at')
      .gte('created_at', twentyEightDaysAgo)
      .limit(300),
    adminDb
      .from('ad_events')
      .select('product_id, event_type, created_at')
      .gte('created_at', twentyEightDaysAgo)
      .limit(600),
    adminDb
      .from('audit_events')
      .select('id, action, target_id, result, metadata, created_at')
      .eq('actor_id', user.id)
      .in('action', [
        'seller_product_cost_model',
        'seller_price_alert_rule',
        'seller_demand_watchlist',
        'seller_listing_ab_test',
      ])
      .order('created_at', { ascending: false })
      .limit(200),
  ])

  const myProducts: SellerProductRecord[] = (myProductsRaw || []).map((p) => {
    const cleanSpecs = stripSensitiveSpecs(p.specs)
    return {
      ...p,
      description: String(
        p.description || cleanSpecs.description || cleanSpecs.primary_spec || ''
      ),
      stock_quantity: Number(p.stock_quantity ?? cleanSpecs.stock_quantity ?? 1),
      views_count: Number(p.views_count ?? p.views ?? 0),
      specs: cleanSpecs,
      price: Number(p.price || 0),
    }
  })

  const marketProducts = (marketProductsRaw || []).map((p) => {
    const sellerObj = Array.isArray(p.seller) ? p.seller[0] : p.seller
    const sp = (p.specs || {}) as Record<string, unknown>
    return {
      ...p,
      price: Number(p.price || 0),
      stock_quantity: Number(sp.stock_quantity ?? 1),
      views_count: Number(p.views ?? 0),
      seller_name: sellerObj?.business_name || sellerObj?.full_name || 'Verified Seller',
    }
  })

  // Extract latest cost models, alerts, watchlists, and A/B tests
  const costModelsMap: Record<string, CostModelRecord> = {}
  const priceAlerts: PriceAlertRule[] = []
  const demandWatchlist: DemandWatchItem[] = []
  const abTests: ListingAbTest[] = []

  for (const ev of sellerEventsRaw || []) {
    const meta = (ev.metadata || {}) as Record<string, unknown>
    if (ev.action === 'seller_product_cost_model' && ev.target_id && !costModelsMap[ev.target_id]) {
      costModelsMap[ev.target_id] = {
        productId: ev.target_id,
        purchaseCost: Number(meta.purchaseCost || 0),
        sellerLogistics: Number(meta.sellerLogistics || 0),
        packagingCost: Number(meta.packagingCost || 0),
        adSpend: Number(meta.adSpend || 0),
        otherCost: Number(meta.otherCost || 0),
        minMarginPercent: Number(meta.minMarginPercent || 15),
        updatedAt: ev.created_at,
      }
    } else if (ev.action === 'seller_price_alert_rule' && ev.result !== 'deleted') {
      priceAlerts.push({
        id: ev.id,
        productId: String(ev.target_id || meta.productId || ''),
        productTitle: String(meta.productTitle || 'Product'),
        alertType: (meta.alertType as PriceAlertRule['alertType']) || 'competitor_drop',
        thresholdPercent: Number(meta.thresholdPercent || 5),
        minPreferredPrice: meta.minPreferredPrice ? Number(meta.minPreferredPrice) : null,
        maxPreferredPrice: meta.maxPreferredPrice ? Number(meta.maxPreferredPrice) : null,
        frequency: (meta.frequency as PriceAlertRule['frequency']) || 'daily',
        createdAt: ev.created_at,
      })
    } else if (ev.action === 'seller_demand_watchlist' && ev.result !== 'deleted') {
      demandWatchlist.push({
        id: ev.id,
        label: String(meta.label || 'Watch Item'),
        category: String(meta.category || 'All'),
        keyword: String(meta.keyword || ''),
        alertTrigger: (meta.alertTrigger as DemandWatchItem['alertTrigger']) || 'interest_spike',
        frequency: (meta.frequency as DemandWatchItem['frequency']) || 'daily',
        createdAt: ev.created_at,
      })
    } else if (ev.action === 'seller_listing_ab_test') {
      abTests.push({
        id: ev.id,
        productId: String(ev.target_id || meta.productId || ''),
        productTitle: String(meta.productTitle || 'Listing'),
        variableType: meta.variableType === 'main_image' ? 'main_image' : 'title',
        variantA: String(meta.variantA || ''),
        variantB: String(meta.variantB || ''),
        baselineViews: Number(meta.baselineViews || 0),
        status: (ev.result as ListingAbTest['status']) || 'running',
        createdAt: ev.created_at,
        resolvedAt: meta.resolvedAt ? String(meta.resolvedAt) : null,
      })
    }
  }

  // Price comparisons & listing quality per seller product
  const comparablesByProduct: Record<string, ComparableMatchResult> = {}
  const qualityByProduct: Record<string, ListingQualityAssessment> = {}
  const funnelByProduct: Record<string, FunnelDiagnosis> = {}

  const ordersByProduct = new Map<string, number>()
  for (const o of marketOrdersRaw || []) {
    if (o.product_id) {
      ordersByProduct.set(o.product_id, (ordersByProduct.get(o.product_id) || 0) + 1)
    }
  }
  const enquiriesByProduct = new Map<string, number>()
  for (const e of marketEnquiriesRaw || []) {
    if (e.product_id) {
      enquiriesByProduct.set(e.product_id, (enquiriesByProduct.get(e.product_id) || 0) + 1)
    }
  }
  const impressionsByProduct = new Map<string, number>()
  const clicksByProduct = new Map<string, number>()
  for (const a of adEventsRaw || []) {
    if (!a.product_id) continue
    if (a.event_type === 'impression') {
      impressionsByProduct.set(a.product_id, (impressionsByProduct.get(a.product_id) || 0) + 1)
    } else if (a.event_type === 'click') {
      clicksByProduct.set(a.product_id, (clicksByProduct.get(a.product_id) || 0) + 1)
    }
  }

  for (const p of myProducts) {
    comparablesByProduct[p.id] = evaluateComparableListings(p, marketProducts)
    qualityByProduct[p.id] = evaluateListingQuality(p)

    const impressions = impressionsByProduct.get(p.id) || 0
    const clicks = clicksByProduct.get(p.id) || 0
    const views = Number(p.views_count || 0)
    const enquiries = enquiriesByProduct.get(p.id) || 0
    const orders = ordersByProduct.get(p.id) || 0

    let patternLabel = 'Insufficient traffic to diagnose conversion friction yet'
    let possibleInvestigations: string[] = [
      'Collect at least 20+ product views or impressions before drawing conversion conclusions.',
    ]
    let confidence: 'low' | 'medium' | 'high' = 'low'

    if (impressions >= 25 && clicks / Math.max(1, impressions) < 0.03) {
      patternLabel = 'Higher impressions, low click-through rate'
      possibleInvestigations = [
        'Review main product photo sharpness and lighting.',
        'Check whether the title clearly states model, RAM, storage, and condition.',
        'Compare displayed price against equivalent listings in Price Monitoring.',
      ]
      confidence = impressions >= 100 ? 'high' : 'medium'
    } else if (views >= 25 && enquiries === 0 && orders === 0) {
      patternLabel = 'Views recorded, low buyer enquiries'
      possibleInvestigations = [
        'Check for missing category specs (processor, storage, battery health, warranty).',
        'Verify condition and delivery details are clearly stated.',
        'Review comparable prices for equivalent condition units.',
      ]
      confidence = views >= 80 ? 'high' : 'medium'
    } else if (enquiries >= 3 && orders === 0) {
      patternLabel = 'Enquiries received, no completed orders yet'
      possibleInvestigations = [
        'Check enquiry response speed and clarity on accessories/warranty.',
        'Confirm item availability and final delivered price transparency.',
      ]
      confidence = enquiries >= 8 ? 'high' : 'medium'
    } else if (orders > 0) {
      patternLabel = 'Active conversion recorded'
      possibleInvestigations = [
        'Maintain stock accuracy and monitor competitor stock levels to protect margin.',
      ]
      confidence = orders >= 3 ? 'high' : 'medium'
    }

    funnelByProduct[p.id] = {
      productId: p.id,
      observedFacts: { impressions, clicks, views, enquiries, orders },
      patternLabel,
      possibleInvestigations,
      confidence,
    }
  }

  // Aggregated Privacy-Protected Buyer Demand Radar (category-level + brand/model signals)
  const productLookup = new Map<string, (typeof marketProducts)[number]>()
  for (const mp of marketProducts) productLookup.set(mp.id, mp)

  const categoryBuckets = new Map<
    string,
    {
      category: string
      views: number
      enquiries: number
      requests: number
      orders: number
      recentSignals: number
      priorSignals: number
      listings: number
      availableUnits: number
      prices: number[]
    }
  >()

  const getBucket = (catRaw: string) => {
    const cat = catRaw.trim() || 'Other Hardware'
    if (!categoryBuckets.has(cat)) {
      categoryBuckets.set(cat, {
        category: cat,
        views: 0,
        enquiries: 0,
        requests: 0,
        orders: 0,
        recentSignals: 0,
        priorSignals: 0,
        listings: 0,
        availableUnits: 0,
        prices: [],
      })
    }
    return categoryBuckets.get(cat)!
  }

  for (const mp of marketProducts) {
    const b = getBucket(mp.category || 'Other Hardware')
    b.listings += 1
    const qty = Number(mp.stock_quantity ?? 1)
    if (qty > 0) b.availableUnits += qty
    b.views += Number(mp.views_count || 0)
    if (mp.price > 0) b.prices.push(mp.price)
  }

  const addTimedSignal = (
    productId: string | null | undefined,
    createdAt: string,
    weight: number,
    kind: 'enquiries' | 'requests' | 'orders'
  ) => {
    const prod = productId ? productLookup.get(productId) : null
    const b = getBucket(prod?.category || 'Other Hardware')
    b[kind] += 1
    if (createdAt >= fourteenDaysAgo) b.recentSignals += weight
    else b.priorSignals += weight
  }

  for (const e of marketEnquiriesRaw || []) {
    addTimedSignal(e.product_id, e.created_at, 3, 'enquiries')
  }
  for (const r of buyingRequestsRaw || []) {
    addTimedSignal(r.product_id, r.created_at, 4, 'requests')
  }
  for (const o of marketOrdersRaw || []) {
    addTimedSignal(o.product_id, o.created_at, 6, 'orders')
  }

  const demandTrends: DemandTrendItem[] = Array.from(categoryBuckets.values())
    .map((b) => {
      const totalStrongSignals = b.enquiries + b.requests + b.orders
      const demandVolume = Math.min(
        40,
        Math.round(Math.log10(b.views + totalStrongSignals * 10 + 1) * 16)
      )
      const growthPercent =
        b.priorSignals >= 3
          ? Math.round(((b.recentSignals - b.priorSignals) / b.priorSignals) * 100)
          : null
      const growthMomentum =
        growthPercent !== null
          ? Math.max(0, Math.min(30, Math.round(15 + growthPercent / 5)))
          : b.recentSignals > 0
          ? 12
          : 5
      const supplyGap =
        b.listings <= 2
          ? 28
          : b.availableUnits <= 4
          ? 22
          : Math.max(4, Math.min(25, Math.round((totalStrongSignals * 6) / Math.max(1, b.listings))))
      const opportunityScore = Math.min(95, demandVolume + growthMomentum + supplyGap)
      const confidence: 'low' | 'medium' | 'high' =
        totalStrongSignals >= 12 || b.views >= 150
          ? 'high'
          : totalStrongSignals >= 4 || b.views >= 35
          ? 'medium'
          : 'low'

      return {
        key: b.category.toLowerCase().replace(/\s+/g, '-'),
        label: b.category,
        category: b.category,
        recentSignals: b.recentSignals,
        priorSignals: b.priorSignals,
        growthPercent,
        views: b.views,
        enquiries: b.enquiries,
        requests: b.requests,
        orders: b.orders,
        comparableListings: b.listings,
        availableUnits: b.availableUnits,
        opportunityScore,
        confidence,
        factorBreakdown: { demandVolume, growthMomentum, supplyGap },
        medianPrice: median(b.prices),
      }
    })
    .sort((a, b) => b.opportunityScore - a.opportunityScore)

  // Unified Cross-Module Recommended Actions (advisory only — NEVER auto-mutates!)
  const recommendations: UnifiedRecommendation[] = []

  for (const p of myProducts) {
    const comp = comparablesByProduct[p.id]
    const qual = qualityByProduct[p.id]

    if (comp?.sufficientData && comp.position === 'above_median' && (comp.deltaFromMedianPercent || 0) >= 10) {
      recommendations.push({
        id: `price-${p.id}`,
        module: 'pricing',
        priority: 'high',
        title: `Review price on ${p.title}`,
        explanation: `Listed ${comp.deltaFromMedianPercent}% above the comparable ${normalizeConditionBucket(p.condition).replace('_', ' ')} median (₦${comp.medianPrice?.toLocaleString()}). Check your cost model before adjusting.`,
        evidence: `${comp.comparableCount} equivalent listings compared (₦${comp.lowestPrice?.toLocaleString()} – ₦${comp.highestPrice?.toLocaleString()})`,
        sampleSize: comp.comparableCount,
        confidence: comp.comparableCount >= 4 ? 'high' : 'medium',
        actionHref: `/seller/intelligence/pricing?product=${p.id}`,
        actionLabel: 'Simulate Price & Margin',
      })
    }

    if (qual && qual.score < 75 && qual.issues.length > 0) {
      const topIssue = qual.issues[0]
      recommendations.push({
        id: `qual-${p.id}`,
        module: 'listing',
        priority: topIssue.severity === 'critical' ? 'high' : 'medium',
        title: `Complete missing ${topIssue.field} on ${p.title}`,
        explanation: topIssue.reason,
        evidence: `Listing completeness score is ${qual.score}/100 with ${qual.issues.length} gap(s) for ${qual.categoryGroup}.`,
        sampleSize: qual.issues.length,
        confidence: 'high',
        actionHref: `/seller/intelligence/listings?product=${p.id}`,
        actionLabel: 'Open Listing Optimiser',
      })
    }
  }

  for (const trend of demandTrends.slice(0, 3)) {
    if (trend.opportunityScore >= 45) {
      recommendations.push({
        id: `demand-${trend.key}`,
        module: 'demand',
        priority: trend.confidence === 'high' ? 'high' : 'medium',
        title: `Investigate ${trend.label} demand opportunity`,
        explanation: `${trend.views} aggregated views, ${trend.enquiries} enquiries, and ${trend.orders} orders across ${trend.comparableListings} active listing(s). Check supplier cost and margin before sourcing.`,
        evidence: `28-day privacy-protected marketplace aggregate (${trend.availableUnits} units listed).`,
        sampleSize: trend.views + trend.enquiries + trend.orders,
        confidence: trend.confidence,
        actionHref: `/seller/intelligence/demand`,
        actionLabel: 'Inspect Demand Radar',
      })
    }
  }

  const isPro = isProSellerProfile(profile as Record<string, unknown> | null)
  const isProMax = isProMaxSellerProfile(profile as Record<string, unknown> | null)

  const commissionRate = isPro
    ? policy.proCommissionRate
    : policy.standardCommissionRate

  return {
    sellerId: user.id,
    profile: (profile || null) as Record<string, unknown> | null,
    businessName: profile?.business_name || profile?.full_name || 'Your Store',
    isPro,
    isProMax,
    commissionRate,
    myProducts,
    comparablesByProduct,
    qualityByProduct,
    funnelByProduct,
    costModelsMap,
    priceAlerts,
    demandTrends,
    demandWatchlist,
    abTests,
    recommendations: recommendations.slice(0, 12),
    generatedAt: new Date().toISOString(),
  }
}

export async function saveProductCostModelAction(input: {
  productId: string
  purchaseCost: number
  sellerLogistics: number
  packagingCost: number
  adSpend: number
  otherCost: number
  minMarginPercent: number
}): Promise<{ success?: boolean; error?: string }> {
  try {
    const { user, profile, adminDb } = await getAuthedSeller()
    if (!isProSellerProfile(profile as Record<string, unknown> | null)) {
      return { error: 'Profit & Cost Models require Seller Pro or Pro Max.' }
    }

    const { data: prod } = await adminDb
      .from('products')
      .select('id, seller_id')
      .eq('id', input.productId)
      .maybeSingle()

    if (!prod || prod.seller_id !== user.id) {
      return { error: 'Product not found or access denied.' }
    }

    await adminDb.from('audit_events').insert({
      actor_id: user.id,
      action: 'seller_product_cost_model',
      target_type: 'product',
      target_id: input.productId,
      result: 'saved',
      metadata: {
        purchaseCost: Math.max(0, Number(input.purchaseCost || 0)),
        sellerLogistics: Math.max(0, Number(input.sellerLogistics || 0)),
        packagingCost: Math.max(0, Number(input.packagingCost || 0)),
        adSpend: Math.max(0, Number(input.adSpend || 0)),
        otherCost: Math.max(0, Number(input.otherCost || 0)),
        minMarginPercent: Math.max(0, Math.min(80, Number(input.minMarginPercent || 15))),
      },
    })

    revalidatePath('/seller/intelligence/pricing')
    revalidatePath('/seller/intelligence')
    return { success: true }
  } catch (err: unknown) {
    return {
      error: err instanceof Error ? err.message : 'Failed to save cost model.',
    }
  }
}

export async function savePriceAlertRuleAction(input: {
  productId: string
  productTitle: string
  alertType: PriceAlertRule['alertType']
  thresholdPercent: number
  minPreferredPrice?: number | null
  maxPreferredPrice?: number | null
  frequency: PriceAlertRule['frequency']
}): Promise<{ success?: boolean; error?: string }> {
  try {
    const { user, profile, adminDb } = await getAuthedSeller()
    const isProMax = isProMaxSellerProfile(profile as Record<string, unknown> | null)
    const isPro = isProSellerProfile(profile as Record<string, unknown> | null)

    if (!isPro) {
      return { error: 'Price movement alerts require Seller Pro or Pro Max.' }
    }

    if (!isProMax) {
      const { count } = await adminDb
        .from('audit_events')
        .select('id', { count: 'exact', head: true })
        .eq('actor_id', user.id)
        .eq('action', 'seller_price_alert_rule')
        .eq('result', 'active')

      if ((count || 0) >= 5) {
        return {
          error:
            'Seller Pro supports up to 5 active price alerts. Upgrade to Seller Pro Max for unlimited price alerts.',
        }
      }
    }

    const { data: prod } = await adminDb
      .from('products')
      .select('id, seller_id')
      .eq('id', input.productId)
      .maybeSingle()

    if (!prod || prod.seller_id !== user.id) {
      return { error: 'Product not found or access denied.' }
    }

    await adminDb.from('audit_events').insert({
      actor_id: user.id,
      action: 'seller_price_alert_rule',
      target_type: 'product',
      target_id: input.productId,
      result: 'active',
      metadata: {
        productId: input.productId,
        productTitle: input.productTitle,
        alertType: input.alertType,
        thresholdPercent: Math.max(1, Math.min(50, Number(input.thresholdPercent || 5))),
        minPreferredPrice: input.minPreferredPrice || null,
        maxPreferredPrice: input.maxPreferredPrice || null,
        frequency: input.frequency,
      },
    })

    revalidatePath('/seller/intelligence/pricing')
    return { success: true }
  } catch (err: unknown) {
    return {
      error: err instanceof Error ? err.message : 'Failed to save alert rule.',
    }
  }
}

export async function deletePriceAlertRuleAction(
  ruleId: string
): Promise<{ success?: boolean; error?: string }> {
  try {
    const { user, adminDb } = await getAuthedSeller()
    await adminDb
      .from('audit_events')
      .update({ result: 'deleted' })
      .eq('id', ruleId)
      .eq('actor_id', user.id)
      .eq('action', 'seller_price_alert_rule')

    revalidatePath('/seller/intelligence/pricing')
    return { success: true }
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : 'Failed to delete alert.' }
  }
}

export async function addDemandWatchlistAction(input: {
  label: string
  category: string
  keyword: string
  alertTrigger: DemandWatchItem['alertTrigger']
  frequency: DemandWatchItem['frequency']
}): Promise<{ success?: boolean; error?: string }> {
  try {
    const { user, adminDb } = await getAuthedSeller()
    if (!input.label.trim()) return { error: 'Watchlist label is required.' }

    await adminDb.from('audit_events').insert({
      actor_id: user.id,
      action: 'seller_demand_watchlist',
      target_type: 'demand_watch',
      target_id: user.id,
      result: 'active',
      metadata: {
        label: input.label.trim(),
        category: input.category || 'All',
        keyword: input.keyword.trim(),
        alertTrigger: input.alertTrigger,
        frequency: input.frequency,
      },
    })

    revalidatePath('/seller/intelligence/demand')
    return { success: true }
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : 'Failed to add watchlist item.' }
  }
}

export async function deleteDemandWatchlistAction(
  watchId: string
): Promise<{ success?: boolean; error?: string }> {
  try {
    const { user, adminDb } = await getAuthedSeller()
    await adminDb
      .from('audit_events')
      .update({ result: 'deleted' })
      .eq('id', watchId)
      .eq('actor_id', user.id)
      .eq('action', 'seller_demand_watchlist')

    revalidatePath('/seller/intelligence/demand')
    return { success: true }
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : 'Failed to remove watch item.' }
  }
}

export async function applyApprovedListingOptimisationAction(input: {
  productId: string
  title: string
  description: string
}): Promise<{ success?: boolean; error?: string }> {
  try {
    const { user, adminDb } = await getAuthedSeller()
    const cleanTitle = input.title.trim()
    const cleanDesc = input.description.trim()
    if (!cleanTitle || cleanTitle.length < 5) {
      return { error: 'Approved title must be at least 5 characters.' }
    }

    const { data: existing } = await adminDb
      .from('products')
      .select('id, seller_id, title, specs')
      .eq('id', input.productId)
      .maybeSingle()

    if (!existing || existing.seller_id !== user.id) {
      return { error: 'Listing not found or access denied.' }
    }

    const existingSpecs = (existing.specs || {}) as Record<string, unknown>
    const previousDesc = String(existingSpecs.description || existingSpecs.primary_spec || '')
    const now = new Date().toISOString()
    await adminDb
      .from('products')
      .update({
        title: cleanTitle,
        specs: { ...existingSpecs, description: cleanDesc },
        updated_at: now,
      })
      .eq('id', input.productId)
      .eq('seller_id', user.id)

    await adminDb.from('audit_events').insert({
      actor_id: user.id,
      action: 'seller_approved_listing_optimisation',
      target_type: 'product',
      target_id: input.productId,
      result: 'approved',
      metadata: {
        previous_title: existing.title,
        new_title: cleanTitle,
        previous_description: previousDesc,
        new_description: cleanDesc,
        approved_at: now,
      },
    })

    revalidatePath('/seller/intelligence/listings')
    revalidatePath('/seller/listings')
    revalidatePath(`/products/${input.productId}`)
    return { success: true }
  } catch (err: unknown) {
    return {
      error: err instanceof Error ? err.message : 'Failed to apply listing update.',
    }
  }
}

export async function applyBulkListingOptimisationAction(
  items: Array<{ productId: string; title: string; description: string }>
): Promise<{ success?: boolean; updatedCount?: number; error?: string }> {
  try {
    const { profile } = await getAuthedSeller()
    if (!isProMaxSellerProfile(profile as Record<string, unknown> | null)) {
      return {
        error: 'Bulk Listing Optimisation is exclusive to Seller Pro Max.',
      }
    }
    let updatedCount = 0
    for (const item of items.slice(0, 25)) {
      const res = await applyApprovedListingOptimisationAction(item)
      if (res.success) updatedCount += 1
    }
    return { success: true, updatedCount }
  } catch (err: unknown) {
    return {
      error: err instanceof Error ? err.message : 'Bulk update failed.',
    }
  }
}

export async function createListingAbTestAction(input: {
  productId: string
  variableType: 'title' | 'main_image'
  variantB: string
}): Promise<{ success?: boolean; error?: string }> {
  try {
    const { user, profile, adminDb } = await getAuthedSeller()
    if (!isProMaxSellerProfile(profile as Record<string, unknown> | null)) {
      return {
        error: 'Controlled Listing A/B Testing is exclusive to Seller Pro Max.',
      }
    }

    const { data: prod } = await adminDb
      .from('products')
      .select('id, seller_id, title, images, views')
      .eq('id', input.productId)
      .maybeSingle()

    if (!prod || prod.seller_id !== user.id) {
      return { error: 'Listing not found or access denied.' }
    }
    if (!input.variantB.trim()) {
      return { error: 'Variant B value is required.' }
    }

    const variantA =
      input.variableType === 'title'
        ? prod.title
        : Array.isArray(prod.images) && prod.images[0]
        ? prod.images[0]
        : ''

    await adminDb.from('audit_events').insert({
      actor_id: user.id,
      action: 'seller_listing_ab_test',
      target_type: 'product',
      target_id: prod.id,
      result: 'running',
      metadata: {
        productId: prod.id,
        productTitle: prod.title,
        variableType: input.variableType,
        variantA,
        variantB: input.variantB.trim(),
        baselineViews: Number(prod.views || 0),
      },
    })

    revalidatePath('/seller/intelligence/listings')
    return { success: true }
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : 'Failed to create A/B test.' }
  }
}

export async function resolveListingAbTestAction(
  testId: string,
  decision: 'approved_b' | 'kept_a' | 'stopped'
): Promise<{ success?: boolean; error?: string }> {
  try {
    const { user, adminDb } = await getAuthedSeller()
    const { data: ev } = await adminDb
      .from('audit_events')
      .select('*')
      .eq('id', testId)
      .eq('actor_id', user.id)
      .eq('action', 'seller_listing_ab_test')
      .maybeSingle()

    if (!ev) return { error: 'Experiment not found.' }
    const meta = (ev.metadata || {}) as Record<string, unknown>

    if (decision === 'approved_b' && ev.target_id && meta.variantB) {
      if (meta.variableType === 'title') {
        await adminDb
          .from('products')
          .update({ title: String(meta.variantB), updated_at: new Date().toISOString() })
          .eq('id', ev.target_id)
          .eq('seller_id', user.id)
      }
    }

    await adminDb
      .from('audit_events')
      .update({
        result: decision,
        metadata: { ...meta, resolvedAt: new Date().toISOString() },
      })
      .eq('id', testId)
      .eq('actor_id', user.id)

    revalidatePath('/seller/intelligence/listings')
    revalidatePath('/seller/listings')
    return { success: true }
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : 'Could not update test.' }
  }
}
