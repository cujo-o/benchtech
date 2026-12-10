'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getAdminDb, stripSensitiveSpecs } from '@/lib/supabase/admin'

export type SetupDeviceCategory =
  | 'laptop'
  | 'laptop_workstation'
  | 'desktop'
  | 'mini_pc'
  | 'phone_mobile'
  | 'camera_creator'
  | 'gaming_console'
  | 'peripherals_accessories'
  | 'multi_device'

export interface SetupConsultationInput {
  consultationMode: 'quick' | 'detailed' | 'professional'
  setupType: SetupDeviceCategory
  primaryPurpose: string
  secondaryPurposes: string[]
  budgetMax: number
  budgetFlexibility: 'fixed' | 'somewhat_flexible' | 'flexible_if_worth_it'
  valuePriority: 'balanced' | 'performance' | 'lowest_cost'
  conditionPreference: 'any' | 'brand_new_only'
  existingEquipment: string[]
  powerBackupNeeded: boolean
  answers: Record<string, unknown>
}

export interface CatalogProductSummary {
  id: string
  title: string
  price: number
  condition: string
  brand: string
  category: string
  image: string | null
  seller_id: string
  seller_name: string
  seller_verified: boolean
  district: string
  stock_quantity: number
  specs: Record<string, unknown>
}

export interface RecommendedSetupItem {
  roleLabel: string
  optional?: boolean
  product: CatalogProductSummary
  reason: string
  alternatives: CatalogProductSummary[]
}

export interface SetupRecommendationOption {
  laneId: 'balanced' | 'performance' | 'budget'
  laneLabel: string
  headline: string
  totalPrice: number
  withinBudget: boolean
  budgetDelta: number
  compatibilityStatus:
    | 'Verified Compatible'
    | 'Compatible with Condition'
    | 'Not Verified'
  compatibilityNotes: string[]
  missingSpecNotes: string[]
  whyItFits: string
  expectedCapabilities: string[]
  knownLimitations: string[]
  upgradePath: string
  items: RecommendedSetupItem[]
}

export interface SavedBuildRecord {
  id: string
  name: string
  setupType: SetupDeviceCategory
  primaryPurpose: string
  totalPrice: number
  laneLabel: string
  compatibilityStatus: string
  items: Array<{ id: string; title: string; price: number; roleLabel: string }>
  createdAt: string
}

function resolveFirstImage(images: unknown): string | null {
  if (!images) return null
  if (Array.isArray(images)) return String(images[0] || '') || null
  if (typeof images === 'string') {
    try {
      const parsed = JSON.parse(images)
      if (Array.isArray(parsed)) return String(parsed[0] || '') || null
    } catch {
      return images.startsWith('http') ? images : null
    }
  }
  return null
}

function parseRamGb(specs: Record<string, unknown>, title: string): number | null {
  const raw = `${specs?.ram || ''} ${title || ''}`
  const m = raw.match(/\b(4|8|12|16|24|32|48|64|128)\s*GB\s*(RAM|DDR|Unified)?\b/i)
  return m ? Number(m[1]) : null
}

function parseStorageGb(specs: Record<string, unknown>, title: string): number | null {
  const raw = `${specs?.storage || ''} ${title || ''}`
  const tbMatch = raw.match(/\b(1|2|4|8)\s*TB\b/i)
  if (tbMatch) return Number(tbMatch[1]) * 1024
  const gbMatch = raw.match(/\b(64|128|256|512|1000)\s*GB\b/i)
  return gbMatch ? Number(gbMatch[1]) : null
}

function hasDedicatedGpu(specs: Record<string, unknown>, title: string): boolean {
  const raw = `${specs?.gpu || ''} ${specs?.graphics || ''} ${title}`.toLowerCase()
  return /rtx|gtx|radeon rx|quadro|arc a|geforce|dedicated|nvidia|mx\d{3}/i.test(raw)
}

function isComputerSetup(type: SetupDeviceCategory): boolean {
  return (
    type === 'laptop' ||
    type === 'laptop_workstation' ||
    type === 'desktop' ||
    type === 'mini_pc'
  )
}

/**
 * Deterministic compatibility & data-completeness evaluator (Spec §8.2, §8.3, §8.4, §9.4).
 * Never returns "Verified Compatible" when required hardware specs are missing.
 */
function evaluateConfigurationCompatibility(
  items: RecommendedSetupItem[],
  input: SetupConsultationInput
): {
  status: 'Verified Compatible' | 'Compatible with Condition' | 'Not Verified'
  notes: string[]
  missingSpecs: string[]
} {
  const notes: string[] = []
  const missingSpecs: string[] = []
  let hasCondition = false

  const primary = items[0]?.product
  if (!primary) {
    return {
      status: 'Not Verified',
      notes: ['No primary device selected.'],
      missingSpecs: ['Primary device specifications'],
    }
  }

  const pSpecs = primary.specs || {}
  const ramGb = parseRamGb(pSpecs, primary.title)
  const storageGb = parseStorageGb(pSpecs, primary.title)

  if (isComputerSetup(input.setupType)) {
    if (!pSpecs.processor && !/core i|ryzen|m1|m2|m3|m4|xeon|celeron|snapdragon/i.test(primary.title)) {
      missingSpecs.push('Processor model not specified in listing')
    }
    if (ramGb === null) {
      missingSpecs.push('RAM capacity not specified in listing')
    }
    if (storageGb === null) {
      missingSpecs.push('Storage capacity not specified in listing')
    }
    if (!pSpecs.warranty) {
      missingSpecs.push('Warranty coverage not listed — confirm with seller')
    }
  } else if (input.setupType === 'phone_mobile') {
    if (storageGb === null) {
      missingSpecs.push('Storage capacity not specified in listing')
    }
    if (primary.condition !== 'brand_new' && !pSpecs.battery_health) {
      missingSpecs.push('Battery health % not recorded — verify during handover')
    }
  }

  // Multi-item compatibility checks
  if (items.length > 1) {
    const hasMonitor = items.some((i) =>
      /monitor|display/i.test(`${i.roleLabel} ${i.product.category} ${i.product.title}`)
    )
    if (hasMonitor && (input.setupType === 'laptop_workstation' || input.setupType === 'laptop')) {
      const portsRaw = String(pSpecs.ports || pSpecs.connectivity || '').toLowerCase()
      if (!portsRaw) {
        hasCondition = true
        notes.push(
          'Condition: Confirm HDMI or USB-C DisplayPort Alt Mode output on this exact laptop before adding a second display or dock.'
        )
      } else {
        notes.push('External display connectivity noted in product specs.')
      }
    }
    if (input.setupType === 'desktop') {
      hasCondition = true
      notes.push(
        'Condition: Verify physical display cable (HDMI/DisplayPort) and power supply headroom for any future GPU upgrade.'
      )
    }
  }

  if (
    input.powerBackupNeeded &&
    !items.some((i) => /ups|inverter|surge|power/i.test(`${i.roleLabel} ${i.product.title}`))
  ) {
    hasCondition = true
    notes.push(
      'Condition: No compatible UPS or surge protector is currently in stock in the catalog — consider adding one separately for Abuja power stability.'
    )
  }

  if (primary.seller_verified) {
    notes.push('Listed by a TechTrust-verified Abuja seller with physical handover inspection.')
  } else {
    hasCondition = true
    notes.push('Condition: Inspect device serial, ports, and accessories carefully before sharing your handover OTP.')
  }

  if (missingSpecs.length >= 2) {
    return {
      status: 'Not Verified',
      notes,
      missingSpecs,
    }
  }

  if (hasCondition || missingSpecs.length === 1) {
    return {
      status: 'Compatible with Condition',
      notes,
      missingSpecs,
    }
  }

  return {
    status: 'Verified Compatible',
    notes,
    missingSpecs,
  }
}

export async function generateAdaptiveSetupRecommendations(
  input: SetupConsultationInput
): Promise<{
  ok: boolean
  error?: string
  budgetNotice?: string
  conflictNotice?: string
  workloadSummary: string
  options: SetupRecommendationOption[]
}> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return {
      ok: false,
      error: 'Please sign in to generate setup recommendations.',
      workloadSummary: '',
      options: [],
    }
  }

  const adminDb = getAdminDb()
  const { data: rawProducts } = await adminDb
    .from('products')
    .select(
      'id, title, price, condition, brand, category, images, seller_id, specs, location, status, profiles!products_seller_id_fkey(business_name, full_name, district, tech_trust_status)'
    )
    .eq('status', 'published')
    .order('created_at', { ascending: false })
    .limit(180)

  const allProducts: CatalogProductSummary[] = (rawProducts || [])
    .filter((p) => {
      const sp = (p.specs || {}) as Record<string, unknown>
      return Number(sp.stock_quantity ?? 1) > 0 && Number(p.price || 0) > 0
    })
    .map((p) => {
      const seller = Array.isArray(p.profiles) ? p.profiles[0] : p.profiles
      const sp = (p.specs || {}) as Record<string, unknown>
      return {
        id: String(p.id),
        title: String(p.title || 'Hardware Item'),
        price: Number(p.price || 0),
        condition: String(p.condition || 'used'),
        brand: String(p.brand || 'Generic'),
        category: String(p.category || 'hardware').toLowerCase(),
        image: resolveFirstImage(p.images),
        seller_id: String(p.seller_id),
        seller_name: String(
          seller?.business_name || seller?.full_name || 'Abuja Vendor'
        ),
        seller_verified: seller?.tech_trust_status === 'verified',
        district: String(seller?.district || p.location || 'Abuja'),
        stock_quantity: Number(sp.stock_quantity ?? 1),
        specs: stripSensitiveSpecs(sp),
      }
    })

  // Apply condition preference strictly (do not silently return used items when Brand New Only is requested unless informing user)
  let conditionFallbackNote = ''
  const conditionFiltered =
    input.conditionPreference === 'brand_new_only'
      ? allProducts.filter((p) => p.condition === 'brand_new')
      : allProducts

  const candidatePool =
    conditionFiltered.length > 0 ? conditionFiltered : allProducts
  if (
    input.conditionPreference === 'brand_new_only' &&
    conditionFiltered.length === 0 &&
    allProducts.length > 0
  ) {
    conditionFallbackNote =
      'No Brand New (Sealed) listings matched this category right now; showing verified pre-owned/open-box alternatives clearly labeled below.'
  }

  if (candidatePool.length === 0) {
    return {
      ok: false,
      error: 'No active inventory is currently available in the catalog.',
      workloadSummary: '',
      options: [],
    }
  }

  // Categorize live catalog
  const phonePool = candidatePool.filter(
    (p) =>
      p.category === 'phones' ||
      p.category === 'tablets' ||
      /iphone|samsung|galaxy|pixel|ipad|redmi|xiaomi|infinix|tecno/i.test(p.title)
  )
  const cameraPool = candidatePool.filter(
    (p) =>
      p.category === 'cameras' ||
      /camera|osmo|dji|gopro|canon|sony alpha|nikon|lens|gimbal|microphone/i.test(
        p.title
      )
  )
  const consolePool = candidatePool.filter(
    (p) =>
      p.category === 'gaming' ||
      /ps4|ps5|playstation|xbox|nintendo|steam deck|console/i.test(p.title)
  )
  const computerPool = candidatePool.filter(
    (p) =>
      p.category === 'laptops' ||
      p.category === 'components' ||
      /laptop|macbook|thinkpad|latitude|vostro|pavilion|elitebook|zenbook|omen|legion|pc|desktop|mini pc|nuc|mac mini/i.test(
        p.title
      )
  )
  const monitorPool = candidatePool.filter(
    (p) =>
      p.category === 'monitors' || /monitor|display|screen|hisense/i.test(p.title)
  )
  const upsPool = candidatePool.filter((p) =>
    /ups|inverter|surge|power station|power bank/i.test(p.title)
  )
  const peripheralPool = candidatePool.filter(
    (p) =>
      ['accessories', 'monitors', 'networking', 'wearables', 'smart_home'].includes(
        p.category
      ) ||
      /monitor|keyboard|mouse|headset|headphone|earbud|airpods|watch|starlink|router|ssd|dock|ups/i.test(
        p.title
      )
  )

  let primaryCandidates = candidatePool
  let primaryRoleLabel = 'Primary Device'

  if (input.setupType === 'phone_mobile') {
    primaryCandidates = phonePool.length > 0 ? phonePool : candidatePool
    primaryRoleLabel = 'Primary Smartphone / Tablet'
  } else if (input.setupType === 'camera_creator') {
    primaryCandidates = cameraPool.length > 0 ? cameraPool : candidatePool
    primaryRoleLabel = 'Primary Camera / Creator Gear'
  } else if (input.setupType === 'gaming_console') {
    primaryCandidates = consolePool.length > 0 ? consolePool : candidatePool
    primaryRoleLabel = 'Primary Gaming Console / Rig'
  } else if (input.setupType === 'peripherals_accessories') {
    primaryCandidates = peripheralPool.length > 0 ? peripheralPool : candidatePool
    primaryRoleLabel = 'Primary Display / Peripheral'
  } else if (isComputerSetup(input.setupType)) {
    primaryCandidates = computerPool.length > 0 ? computerPool : candidatePool
    primaryRoleLabel =
      input.setupType === 'desktop'
        ? 'Primary Desktop System'
        : input.setupType === 'mini_pc'
        ? 'Primary Compact / Mini PC'
        : 'Primary Laptop'
  } else {
    primaryCandidates = candidatePool
    primaryRoleLabel = 'Lead Setup Device'
  }

  // Workload requirement inference (Spec §5 & §7.3)
  const allPurposes = [input.primaryPurpose, ...(input.secondaryPurposes || [])]
  const ans = input.answers || {}

  const needsDedicatedGpu =
    allPurposes.includes('gaming') ||
    allPurposes.includes('3d_animation') ||
    (allPurposes.includes('ai_ml') && ans.aiLocation === 'local') ||
    (allPurposes.includes('engineering_cad') && ans.cadDimension !== '2d_only') ||
    (allPurposes.includes('content_creation') &&
      ['4k', '6k_8k'].includes(String(ans.videoResolution || ''))) ||
    (allPurposes.includes('programming') &&
      String(ans.devType || '') === 'game_dev')

  const needsHighRam =
    allPurposes.includes('cybersecurity') ||
    allPurposes.includes('3d_animation') ||
    allPurposes.includes('ai_ml') ||
    ans.runsVirtualMachines === 'yes' ||
    ans.usesDocker === 'yes' ||
    ans.cadComplexity === 'large' ||
    ['4k', '6k_8k'].includes(String(ans.videoResolution || ''))

  const targetRamGb = needsHighRam ? 16 : 8
  const customQuery = String(ans.customNotes || '').trim().toLowerCase()
  const excludedBrands = String(ans.avoidBrands || '')
    .toLowerCase()
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)

  // Hard filter excluded brands if customer specified any
  const brandFiltered =
    excludedBrands.length > 0
      ? primaryCandidates.filter(
          (p) =>
            !excludedBrands.some((eb) =>
              `${p.brand} ${p.title}`.toLowerCase().includes(eb)
            )
        )
      : primaryCandidates
  const activePrimaryPool =
    brandFiltered.length > 0 ? brandFiltered : primaryCandidates

  // Conflict detection (Spec §4 & §12)
  const maxBudget = Math.max(0, Number(input.budgetMax || 0))
  let conflictNotice: string | undefined
  if (
    maxBudget > 0 &&
    maxBudget < 350000 &&
    (ans.targetResolution === '4k' ||
      ans.videoResolution === '6k_8k' ||
      ans.aiLocation === 'local')
  ) {
    conflictNotice =
      'Budget vs. workload trade-off detected: 4K/local AI workloads typically require dedicated GPU hardware above ₦350,000. Below we prioritize the most capable live options near your budget and clearly list capability limits.'
  }

  const scoredPrimary = activePrimaryPool
    .map((item) => {
      let score = 50
      const ramGb = parseRamGb(item.specs, item.title)
      const storageGb = parseStorageGb(item.specs, item.title)
      const hasGpu = hasDedicatedGpu(item.specs, item.title)

      if (item.seller_verified) score += 12

      if (ramGb !== null) {
        if (ramGb >= targetRamGb) score += 14
        else if (ramGb < targetRamGb) score -= 8
      }
      if (storageGb !== null) {
        const minStor = ans.storageTarget === '1tb_plus' ? 1000 : 256
        if (storageGb >= minStor) score += 10
      }

      // Spec §1.3 & §5.5: Do NOT automatically push an expensive dedicated GPU on ordinary programmers/students/office users!
      if (needsDedicatedGpu) {
        score += hasGpu ? 20 : -10
      } else if (
        allPurposes.every((p) =>
          ['programming', 'student', 'office_business', 'general'].includes(p)
        )
      ) {
        // Favor battery/portability/value over unnecessary heavy gaming GPUs
        if (!hasGpu && isComputerSetup(input.setupType)) score += 6
      }

      if (
        customQuery &&
        `${item.title} ${item.brand} ${item.category}`
          .toLowerCase()
          .includes(customQuery)
      ) {
        score += 45
      }

      if (
        ans.preferredBrand &&
        ans.preferredBrand !== 'any' &&
        `${item.brand} ${item.title}`
          .toLowerCase()
          .includes(String(ans.preferredBrand).toLowerCase())
      ) {
        score += 20
      }

      if (input.setupType === 'phone_mobile' && ans.mobileOs) {
        const isApple = /iphone|ipad|apple/i.test(`${item.title} ${item.brand}`)
        if (ans.mobileOs === 'ios' && isApple) score += 25
        if (ans.mobileOs === 'android' && !isApple) score += 25
      }

      if (input.setupType === 'mini_pc' && /mini|nuc|compact|small/i.test(item.title)) {
        score += 20
      }

      if (maxBudget > 0 && item.price <= maxBudget) {
        score += 12
      }

      return { item, score, ramGb, storageGb, hasGpu }
    })
    .sort((a, b) => b.score - a.score)

  const ownsMonitor = (input.existingEquipment || []).includes('monitor')
  const effectiveCeiling =
    input.budgetFlexibility === 'flexible_if_worth_it'
      ? Math.round(maxBudget * 1.2)
      : input.budgetFlexibility === 'somewhat_flexible'
      ? Math.round(maxBudget * 1.1)
      : maxBudget

  function buildSetupOption(
    laneId: 'balanced' | 'performance' | 'budget',
    laneLabel: string,
    primaryEntry: (typeof scoredPrimary)[0],
    includeCompanion: boolean
  ): SetupRecommendationOption {
    const items: RecommendedSetupItem[] = []
    const mainItem = primaryEntry.item
    const alternatives = scoredPrimary
      .map((s) => s.item)
      .filter((i) => i.id !== mainItem.id)
      .slice(0, 4)

    const ramNote = primaryEntry.ramGb ? `${primaryEntry.ramGb}GB RAM` : null
    const storNote = primaryEntry.storageGb
      ? primaryEntry.storageGb >= 1024
        ? `${Math.round(primaryEntry.storageGb / 1024)}TB storage`
        : `${primaryEntry.storageGb}GB storage`
      : null
    const specHighlight = [ramNote, storNote].filter(Boolean).join(', ')

    items.push({
      roleLabel: primaryRoleLabel,
      product: mainItem,
      reason: specHighlight
        ? `Matched to your ${input.primaryPurpose.replace(/_/g, ' ')} workload (${specHighlight}).`
        : `Selected from live Abuja stock for ${input.primaryPurpose.replace(/_/g, ' ')} use.`,
      alternatives,
    })

    if (includeCompanion) {
      let companionPool: CatalogProductSummary[] = []
      let companionLabel = 'Companion Peripheral'

      if (
        (input.setupType === 'gaming_console' ||
          input.setupType === 'laptop_workstation' ||
          input.setupType === 'desktop' ||
          input.setupType === 'mini_pc') &&
        !ownsMonitor
      ) {
        companionPool = monitorPool
        companionLabel = 'External Monitor / Display'
      } else if (input.setupType === 'phone_mobile') {
        companionPool = [...cameraPool, ...peripheralPool]
        companionLabel = 'Creator / Audio Companion'
      } else if (input.setupType === 'camera_creator') {
        companionPool = [...computerPool, ...monitorPool, ...peripheralPool]
        companionLabel = 'Editing / Monitoring Companion'
      } else if (input.setupType === 'multi_device') {
        companionPool = candidatePool.filter(
          (p) => p.category !== mainItem.category
        )
        companionLabel = 'Secondary Ecosystem Device'
      }

      const validCompanions = companionPool.filter((c) => c.id !== mainItem.id)
      if (validCompanions.length > 0) {
        const sortedComp = [...validCompanions].sort((a, b) =>
          laneId === 'performance' ? b.price - a.price : a.price - b.price
        )
        const chosenComp = sortedComp[0]
        // Do not silently push fixed-budget build over max budget because of optional companion
        if (
          input.budgetFlexibility !== 'fixed' ||
          maxBudget === 0 ||
          mainItem.price + chosenComp.price <= maxBudget
        ) {
          items.push({
            roleLabel: companionLabel,
            optional: input.setupType !== 'laptop_workstation' && input.setupType !== 'desktop',
            product: chosenComp,
            reason: `Pairs with ${mainItem.title} for your ${input.setupType.replace(/_/g, ' ')} workflow.`,
            alternatives: sortedComp.slice(1, 4),
          })
        }
      }
    }

    // Power backup / UPS companion if requested and available in live inventory
    if (input.powerBackupNeeded && upsPool.length > 0) {
      const upsItem = upsPool.find((u) => !items.some((i) => i.product.id === u.id))
      if (
        upsItem &&
        (input.budgetFlexibility !== 'fixed' ||
          maxBudget === 0 ||
          items.reduce((s, x) => s + x.product.price, 0) + upsItem.price <= maxBudget)
      ) {
        items.push({
          roleLabel: 'Power Protection (UPS / Backup)',
          optional: true,
          product: upsItem,
          reason: 'Added for Abuja power interruption protection as requested.',
          alternatives: upsPool.filter((u) => u.id !== upsItem.id).slice(0, 3),
        })
      }
    }

    const totalPrice = items.reduce((sum, entry) => sum + entry.product.price, 0)
    const withinBudget = maxBudget > 0 ? totalPrice <= effectiveCeiling : true
    const budgetDelta = maxBudget > 0 ? totalPrice - maxBudget : 0

    const compat = evaluateConfigurationCompatibility(items, input)

    const expectedCapabilities: string[] = [
      `Suited for ${input.primaryPurpose.replace(/_/g, ' ')}${
        input.secondaryPurposes.length > 0
          ? ` and ${input.secondaryPurposes
              .slice(0, 2)
              .map((s) => s.replace(/_/g, ' '))
              .join(', ')}`
          : ''
      } tasks based on listed hardware.`,
    ]
    if (needsDedicatedGpu && !primaryEntry.hasGpu && isComputerSetup(input.setupType)) {
      expectedCapabilities.push(
        'Note: Dedicated GPU details are not confirmed on this unit — suited to lighter settings unless GPU spec is verified.'
      )
    }

    const knownLimitations: string[] = []
    if (!withinBudget) {
      knownLimitations.push(
        `Estimated total exceeds your ₦${maxBudget.toLocaleString()} target by ₦${Math.abs(
          budgetDelta
        ).toLocaleString()} based on live catalog prices.`
      )
    }
    if (compat.missingSpecs.length > 0) {
      knownLimitations.push(
        `Missing seller specs: ${compat.missingSpecs.join('; ')}.`
      )
    }
    if (allPurposes.includes('gaming')) {
      knownLimitations.push(
        'Exact game FPS varies by title, graphics preset, and driver version; no unverified FPS figure is promised.'
      )
    }
    if (knownLimitations.length === 0) {
      knownLimitations.push(
        'Verify physical condition, ports, and battery health in person before sharing your handover OTP.'
      )
    }

    return {
      laneId,
      laneLabel,
      headline:
        items.length > 1
          ? `${mainItem.title} + ${items[1].product.title}`
          : mainItem.title,
      totalPrice,
      withinBudget,
      budgetDelta,
      compatibilityStatus: compat.status,
      compatibilityNotes: compat.notes,
      missingSpecNotes: compat.missingSpecs,
      whyItFits: `Matched from live Abuja inventory (${input.consultationMode} depth) prioritizing ${input.valuePriority.replace(
        /_/g,
        ' '
      )}.`,
      expectedCapabilities,
      knownLimitations,
      upgradePath:
        isComputerSetup(input.setupType)
          ? 'Confirm whether RAM is soldered or socketed and check free M.2/SSD bays with the seller if future upgrades matter.'
          : 'You can swap any item above with compatible live listings before adding to cart.',
      items,
    }
  }

  const options: SetupRecommendationOption[] = []
  const usedPrimaryIds = new Set<string>()

  const wantsCompanion =
    input.setupType === 'laptop_workstation' ||
    input.setupType === 'desktop' ||
    input.setupType === 'mini_pc' ||
    input.setupType === 'multi_device' ||
    ans.includeCompanion === 'yes'

  // Strict budget filtering for fixed budgets (Spec §8.5)
  const affordable =
    maxBudget > 0
      ? scoredPrimary.filter((s) => s.item.price <= effectiveCeiling)
      : scoredPrimary

  const balancedPrimary =
    input.budgetFlexibility === 'fixed'
      ? affordable[0]
      : affordable[0] ||
        [...scoredPrimary].sort((a, b) => a.item.price - b.item.price)[0]

  if (balancedPrimary) {
    usedPrimaryIds.add(balancedPrimary.item.id)
    options.push(
      buildSetupOption(
        'balanced',
        'Best Value / Balanced',
        balancedPrimary,
        wantsCompanion
      )
    )
  }

  // Best Performance (only if genuinely distinct from Balanced!)
  const perfPool =
    input.budgetFlexibility === 'fixed' && maxBudget > 0
      ? affordable
      : scoredPrimary
  const perfPrimary = [...perfPool]
    .filter((s) => !usedPrimaryIds.has(s.item.id))
    .sort((a, b) => b.score + b.item.price / 200000 - (a.score + a.item.price / 200000))[0]

  if (perfPrimary) {
    usedPrimaryIds.add(perfPrimary.item.id)
    options.push(
      buildSetupOption(
        'performance',
        'Best Performance',
        perfPrimary,
        wantsCompanion || input.setupType === 'gaming_console'
      )
    )
  }

  // Budget Alternative (only if genuinely distinct!)
  const budgetPool =
    input.budgetFlexibility === 'fixed' && maxBudget > 0
      ? affordable
      : scoredPrimary
  const budgetPrimary = [...budgetPool]
    .filter((s) => !usedPrimaryIds.has(s.item.id))
    .sort((a, b) => a.item.price - b.item.price)[0]

  if (budgetPrimary) {
    usedPrimaryIds.add(budgetPrimary.item.id)
    options.push(
      buildSetupOption('budget', 'Budget Alternative', budgetPrimary, false)
    )
  }

  // If strict fixed budget yielded zero options, explain gap clearly and show closest available reference option
  let budgetNotice: string | undefined = conditionFallbackNote || undefined
  if (maxBudget > 0 && options.length === 0) {
    const cheapest = [...scoredPrimary].sort((a, b) => a.item.price - b.item.price)[0]
    budgetNotice = `No live listing currently fits your strict ₦${maxBudget.toLocaleString()} ceiling (lowest matching Abuja listing is ₦${cheapest.item.price.toLocaleString()}). Increase your budget or switch flexibility to "Somewhat Flexible" to explore options.`
  } else if (maxBudget > 0 && !options.some((o) => o.withinBudget)) {
    const cheapestAvailable = Math.min(...activePrimaryPool.map((p) => p.price))
    budgetNotice = `No active listing in this category is currently priced at or below ₦${maxBudget.toLocaleString()} (lowest available is ₦${cheapestAvailable.toLocaleString()}). Showing the closest live options below.${
      conditionFallbackNote ? ` ${conditionFallbackNote}` : ''
    }`
  }

  return {
    ok: true,
    budgetNotice,
    conflictNotice,
    workloadSummary: `${input.setupType.replace(/_/g, ' ').toUpperCase()} • ${input.primaryPurpose.replace(/_/g, ' ')}`,
    options,
  }
}

/**
 * Revalidate live stock, published status, AND price changes before Add-to-Cart (Spec §8.5 & §12).
 */
export async function revalidateSetupItemsAction(
  items: Array<string | { id: string; expectedPrice?: number }>
) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return {
      ok: false,
      validItems: [],
      warnings: ['Please sign in to add a setup to cart.'],
      priceChanged: false,
    }
  }

  const normalized = items.map((entry) =>
    typeof entry === 'string'
      ? { id: entry, expectedPrice: undefined }
      : entry
  )
  const productIds = normalized.map((n) => n.id).filter(Boolean)

  const adminDb = getAdminDb()
  const { data: liveProducts } = await adminDb
    .from('products')
    .select(
      'id, title, price, status, condition, brand, images, seller_id, specs'
    )
    .in('id', productIds)

  const validItems: Array<Record<string, unknown>> = []
  const warnings: string[] = []
  let priceChanged = false

  for (const req of normalized) {
    const found = (liveProducts || []).find((p) => p.id === req.id)
    const foundSpecs = (found?.specs || {}) as Record<string, unknown>
    if (
      !found ||
      found.status !== 'published' ||
      Number(foundSpecs.stock_quantity ?? 1) <= 0
    ) {
      warnings.push(
        `"${found?.title || 'An item'}" is no longer available in stock and was removed.`
      )
      continue
    }

    const livePrice = Number(found.price || 0)
    if (
      typeof req.expectedPrice === 'number' &&
      Math.abs(livePrice - req.expectedPrice) >= 100
    ) {
      priceChanged = true
      warnings.push(
        `"${found.title}" updated price from ₦${req.expectedPrice.toLocaleString()} to ₦${livePrice.toLocaleString()}.`
      )
    }

    validItems.push({
      ...found,
      specs: stripSensitiveSpecs(found.specs as Record<string, unknown> | null),
    })
  }

  return {
    ok: validItems.length > 0,
    validItems,
    warnings,
    priceChanged,
  }
}

/**
 * Private account-based saved builds with strict ownership enforcement (Spec §9.3 & §11).
 */
export async function saveSetupBuildAction(input: {
  name: string
  setupType: SetupDeviceCategory
  primaryPurpose: string
  option: SetupRecommendationOption
}): Promise<{ ok: boolean; error?: string; buildId?: string }> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) return { ok: false, error: 'Sign in to save builds.' }

  const adminDb = getAdminDb()
  const { data, error } = await adminDb
    .from('audit_events')
    .insert({
      actor_id: user.id,
      action: 'saved_setup_build',
      target_type: 'setup_build',
      target_id: user.id,
      result: 'saved',
      metadata: {
        name: input.name.trim() || input.option.headline,
        setupType: input.setupType,
        primaryPurpose: input.primaryPurpose,
        laneLabel: input.option.laneLabel,
        totalPrice: input.option.totalPrice,
        compatibilityStatus: input.option.compatibilityStatus,
        items: input.option.items.map((i) => ({
          id: i.product.id,
          title: i.product.title,
          price: i.product.price,
          roleLabel: i.roleLabel,
        })),
      },
    })
    .select('id')
    .single()

  if (error) return { ok: false, error: error.message }
  revalidatePath('/build')
  return { ok: true, buildId: data?.id }
}

export async function getSavedSetupBuildsAction(): Promise<SavedBuildRecord[]> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return []

  const adminDb = getAdminDb()
  const { data } = await adminDb
    .from('audit_events')
    .select('id, metadata, created_at')
    .eq('actor_id', user.id)
    .eq('action', 'saved_setup_build')
    .eq('result', 'saved')
    .order('created_at', { ascending: false })
    .limit(15)

  return (data || []).map((row) => {
    const m = (row.metadata || {}) as Record<string, unknown>
    return {
      id: row.id,
      name: String(m.name || 'Saved Setup'),
      setupType: (m.setupType as SetupDeviceCategory) || 'laptop',
      primaryPurpose: String(m.primaryPurpose || 'general'),
      totalPrice: Number(m.totalPrice || 0),
      laneLabel: String(m.laneLabel || 'Balanced'),
      compatibilityStatus: String(m.compatibilityStatus || 'Compatible with Condition'),
      items: Array.isArray(m.items)
        ? (m.items as SavedBuildRecord['items'])
        : [],
      createdAt: row.created_at,
    }
  })
}

export async function deleteSavedSetupBuildAction(buildId: string) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { ok: false }

  const adminDb = getAdminDb()
  await adminDb
    .from('audit_events')
    .update({ result: 'deleted' })
    .eq('id', buildId)
    .eq('actor_id', user.id)
    .eq('action', 'saved_setup_build')

  revalidatePath('/build')
  return { ok: true }
}

export async function reportSetupRecommendationIssueAction(input: {
  laneId: string
  productIds: string[]
  note: string
}) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { ok: false, error: 'Sign in required.' }

  const adminDb = getAdminDb()
  await adminDb.from('audit_events').insert({
    actor_id: user.id,
    action: 'setup_recommendation_feedback',
    target_type: 'setup_build',
    target_id: input.laneId,
    result: 'reported',
    metadata: {
      product_ids: input.productIds,
      note: input.note.trim().slice(0, 500),
    },
  })

  return { ok: true }
}
