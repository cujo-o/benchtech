'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getAdminDb } from '@/lib/supabase/admin'
import {
  checkListingPublishingEligibility,
  getSellerListingBillingSummary,
  settleListingPublishingFee,
  type SellerListingBillingSummary,
} from '@/lib/seller/listingBilling'

const OFF_PLATFORM_PATTERN =
  /(\b0[789][01]\d{8}\b|\b234[789][01]\d{8}\b|wa\.me|whatsapp)/i

export async function getMyListingBillingSummaryAction(): Promise<SellerListingBillingSummary | null> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) return null
  return getSellerListingBillingSummary(user.id)
}

export async function createProductListingAction(payload: {
  title: string
  category: string
  brand: string
  model: string
  condition: string
  price: number
  originalPrice?: number
  promoExpiresAt?: string
  quantity: number
  description: string
  images: string[]
  serialOrImei: string
  ownershipProofUrl?: string
  ownershipDeclared?: boolean
  warrantyInfo?: string
  repairHistory?: string
  specs: Record<string, string>
}) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { error: 'Please sign in to publish a listing.' }
  }

  const title = (payload.title || '').trim()
  const description = (payload.description || '').trim()
  const price = Number(payload.price || 0)
  const originalPrice = Number(payload.originalPrice || 0)
  const promoExpiresAtRaw = (payload.promoExpiresAt || '').trim()
  const serialClean = (payload.serialOrImei || '').trim().toUpperCase()
  const categoryClean = (payload.category || 'phones').toLowerCase().trim()
  const isUsedDevice =
    payload.condition === 'uk_used' || payload.condition === 'fairly_used'

  if (!title || price <= 0) {
    return { error: 'Please provide a valid product title and price.' }
  }

  if (!payload.images || payload.images.length === 0) {
    return { error: 'Please upload at least one real photo of the device.' }
  }

  if (payload.ownershipDeclared === false) {
    return {
      error:
        'Please confirm that you are authorized to sell this item and that it is genuine and lawfully obtained.',
    }
  }

  // Enforce honest used-device disclosure (Item 2.B & Part 3.C)
  if (isUsedDevice && description.length < 15) {
    return {
      error:
        'For used devices, please provide clear condition notes (15+ characters) disclosing cosmetic wear, repairs, or any known defects.',
    }
  }

  if (
    isUsedDevice &&
    (categoryClean === 'phones' || categoryClean === 'laptops') &&
    !(payload.specs?.battery_health || '').trim()
  ) {
    return {
      error:
        'Please disclose battery health (or enter "Unknown / Not readable") for used smartphones and laptops.',
    }
  }

  // Validate optional genuine promotional reference price (Additional Improvement B)
  let verifiedOriginalPrice: number | null = null
  let verifiedPromoExpiresAt: string | null = null
  if (originalPrice > 0) {
    if (originalPrice <= price) {
      return {
        error:
          'Original reference price must be strictly higher than the current selling price.',
      }
    }
    const discountPct = Math.round(((originalPrice - price) / originalPrice) * 100)
    if (discountPct > 80) {
      return {
        error:
          'Promotional discounts cannot exceed 80%. Please enter a genuine reference price.',
      }
    }
    if (promoExpiresAtRaw) {
      const parsedExp = new Date(promoExpiresAtRaw)
      if (Number.isNaN(parsedExp.getTime()) || parsedExp.getTime() <= Date.now()) {
        return {
          error: 'Promotion expiry date/time must be in the future.',
        }
      }
      verifiedPromoExpiresAt = parsedExp.toISOString()
    }
    verifiedOriginalPrice = Math.round(originalPrice)
  }

  // Prevent off-platform phone numbers or WhatsApp links in public fields
  if (OFF_PLATFORM_PATTERN.test(`${title} ${description}`)) {
    return {
      error:
        'Please remove phone numbers or external chat links from the title and description. All orders are processed through BenchTech.',
    }
  }

  // 1. Pre-check gifted credits / wallet balance (unlimited listings via pay-per-listing)
  const eligibility = await checkListingPublishingEligibility(user.id, 1)
  if (!eligibility.ok) {
    return {
      error: eligibility.error || 'Insufficient Seller Wallet balance for extra listing fee.',
      requiresWalletTopUp: eligibility.requiresWalletTopUp,
      feeRequiredNaira: eligibility.feeRequiredNaira,
      walletBalanceNaira: eligibility.walletBalanceNaira,
    }
  }

  const adminDb = getAdminDb()

  // 2. Check for duplicate IMEI / Serial Number on active listings
  if (serialClean && serialClean.length >= 5) {
    const { data: existingProducts } = await adminDb
      .from('products')
      .select('id, title, specs')
      .eq('status', 'published')

    const isDuplicateSerial = (existingProducts || []).some((p: Record<string, unknown>) => {
      const specs = (p.specs || {}) as Record<string, unknown>
      const existingSerial = String(specs.serial_number || specs.imei || '')
        .trim()
        .toUpperCase()
      return existingSerial && existingSerial === serialClean
    })

    if (isDuplicateSerial) {
      return {
        error:
          'This IMEI or Serial Number is already registered on another active listing. Duplicate device listings are not permitted.',
      }
    }
  }

  const { data: sellerProfile } = await adminDb
    .from('profiles')
    .select('district, tech_trust_status')
    .eq('id', user.id)
    .maybeSingle()

  // Merge product verification metadata, description, genuine promo pricing, and stock into structured specs
  const mergedSpecs: Record<string, string | number | boolean> = {
    ...payload.specs,
    stock_quantity: Math.max(1, Number(payload.quantity) || 1),
    spec_source: 'seller_reported',
    ownership_declared: true,
  }
  if (description) mergedSpecs.description = description
  if (payload.model) mergedSpecs.model = payload.model
  if (payload.warrantyInfo) mergedSpecs.warranty = payload.warrantyInfo
  if (payload.repairHistory) mergedSpecs.repair_history = payload.repairHistory
  if (verifiedOriginalPrice) {
    mergedSpecs.original_price = verifiedOriginalPrice
    if (verifiedPromoExpiresAt) {
      mergedSpecs.promo_expires_at = verifiedPromoExpiresAt
    }
  }
  if (serialClean) {
    mergedSpecs.serial_masked =
      serialClean.length > 4
        ? `${'*'.repeat(serialClean.length - 4)}${serialClean.slice(-4)}`
        : serialClean
    mergedSpecs.serial_number = serialClean
  }
  if (payload.ownershipProofUrl) {
    mergedSpecs.ownership_proof_url = payload.ownershipProofUrl
    mergedSpecs.product_verification = 'evidence_submitted'
  }

  const now = new Date().toISOString()
  const { data: inserted, error: insertError } = await adminDb
    .from('products')
    .insert({
      seller_id: user.id,
      title,
      category: payload.category.toLowerCase(),
      brand: payload.brand.trim() || 'Generic',
      model: payload.model.trim() || null,
      condition: payload.condition,
      price,
      images: payload.images,
      specs: mergedSpecs,
      location: sellerProfile?.district || 'Abuja',
      status: 'published',
      created_at: now,
      updated_at: now,
    })
    .select('id')
    .single()

  if (insertError || !inserted) {
    return { error: insertError?.message || 'Failed to save product listing.' }
  }

  // 3. Settle gifted credit consumption or wallet deduction (rollback product on race condition)
  const billing = await settleListingPublishingFee({
    sellerId: user.id,
    listingCount: 1,
    productIdOrBatchRef: inserted.id,
    description: `Published listing: ${title}`,
  })

  if (!billing.ok) {
    await adminDb.from('products').delete().eq('id', inserted.id).eq('seller_id', user.id)
    return {
      error: billing.error || 'Unable to settle listing fee.',
      requiresWalletTopUp: billing.requiresWalletTopUp,
      feeRequiredNaira: billing.feeRequiredNaira,
      walletBalanceNaira: billing.walletBalanceNaira,
    }
  }

  // 4. Record audit trail for product verification & high-value monitoring
  try {
    await adminDb.from('audit_events').insert({
      actor_id: user.id,
      action: 'seller_created_product_listing',
      target_type: 'product',
      target_id: inserted.id,
      result: price >= 800000 ? 'high_value_flagged' : 'published',
      metadata: {
        category: payload.category,
        price,
        has_serial: Boolean(serialClean),
        has_ownership_proof: Boolean(payload.ownershipProofUrl),
        free_credit_used: billing.freeCreditsUsed > 0,
        listing_fee_charged_naira: billing.chargedNaira,
      },
    })
  } catch {}

  revalidatePath('/seller/listings')
  revalidatePath('/seller/listings/new')
  revalidatePath('/seller/wallet')
  revalidatePath('/seller/dashboard')
  revalidatePath('/seller/store')
  revalidatePath('/products')
  revalidatePath('/feed')

  return {
    success: true,
    id: inserted.id,
    chargedNaira: billing.chargedNaira,
    freeCreditsUsed: billing.freeCreditsUsed,
  }
}

export async function bulkCreateProductListingsAction(
  rows: Array<{
    title: string
    brand: string
    category: string
    price: number
    condition: string
    stock_quantity: number
    description: string
  }>
) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { error: 'Please sign in to import listings.' }
  }

  if (!Array.isArray(rows) || rows.length === 0) {
    return { error: 'No valid product rows provided for import.' }
  }

  if (rows.length > 100) {
    return { error: 'Please import at most 100 listings per CSV batch.' }
  }

  // Sanitize & validate rows
  const sanitized = rows
    .map((r) => ({
      title: String(r.title || '').trim(),
      brand: String(r.brand || 'Generic').trim() || 'Generic',
      category: String(r.category || 'accessories').trim().toLowerCase(),
      price: Math.round(Number(r.price || 0)),
      condition: String(r.condition || 'uk_used').trim().toLowerCase(),
      stock_quantity: Math.max(1, Math.min(500, Math.round(Number(r.stock_quantity || 1)))),
      description: String(r.description || '').trim(),
    }))
    .filter((r) => r.title.length >= 2 && r.price > 0)

  if (sanitized.length === 0) {
    return { error: 'No valid rows with title and price found.' }
  }

  for (const row of sanitized) {
    if (OFF_PLATFORM_PATTERN.test(`${row.title} ${row.description}`)) {
      return {
        error: `Listing "${row.title}" contains a phone number or WhatsApp link. Remove off-platform contact details before importing.`,
      }
    }
  }

  const eligibility = await checkListingPublishingEligibility(user.id, sanitized.length)
  if (!eligibility.ok) {
    return {
      error: eligibility.error || 'Insufficient Seller Wallet balance for this bulk import.',
      requiresWalletTopUp: eligibility.requiresWalletTopUp,
      feeRequiredNaira: eligibility.feeRequiredNaira,
      walletBalanceNaira: eligibility.walletBalanceNaira,
    }
  }

  const adminDb = getAdminDb()
  const { data: sellerProfile } = await adminDb
    .from('profiles')
    .select('district')
    .eq('id', user.id)
    .maybeSingle()

  const now = new Date().toISOString()
  const payload = sanitized.map((row) => ({
    seller_id: user.id,
    title: row.title,
    brand: row.brand,
    category: row.category,
    price: row.price,
    condition: row.condition,
    specs: {
      stock_quantity: row.stock_quantity,
      description: row.description || 'Verified Abuja hardware listing.',
    },
    location: sellerProfile?.district || 'Abuja',
    images: [],
    status: 'published',
    created_at: now,
    updated_at: now,
  }))

  const { data: insertedRows, error: insertErr } = await adminDb
    .from('products')
    .insert(payload)
    .select('id')

  if (insertErr || !insertedRows || insertedRows.length === 0) {
    return { error: insertErr?.message || 'Bulk database insert failed.' }
  }

  const insertedIds = insertedRows.map((r) => r.id)
  const batchRef = `BULK-${Date.now()}`
  const billing = await settleListingPublishingFee({
    sellerId: user.id,
    listingCount: insertedIds.length,
    productIdOrBatchRef: batchRef,
    description: `Bulk CSV import (${insertedIds.length} listings)`,
  })

  if (!billing.ok) {
    await adminDb
      .from('products')
      .delete()
      .in('id', insertedIds)
      .eq('seller_id', user.id)
    return {
      error: billing.error || 'Unable to settle bulk listing fee.',
      requiresWalletTopUp: billing.requiresWalletTopUp,
      feeRequiredNaira: billing.feeRequiredNaira,
      walletBalanceNaira: billing.walletBalanceNaira,
    }
  }

  revalidatePath('/seller/listings')
  revalidatePath('/seller/bulk-upload')
  revalidatePath('/seller/wallet')
  revalidatePath('/seller/dashboard')
  revalidatePath('/products')
  revalidatePath('/feed')

  return {
    success: true,
    importedCount: insertedIds.length,
    freeCreditsUsed: billing.freeCreditsUsed,
    paidListingsCount: billing.paidListingsCount,
    chargedNaira: billing.chargedNaira,
  }
}

export async function toggleSellerListingStatus(
  productId: string,
  nextStatus: 'published' | 'sold' | 'hidden'
): Promise<void> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) return

  const adminDb = getAdminDb()
  await adminDb
    .from('products')
    .update({
      status: nextStatus,
      updated_at: new Date().toISOString(),
    })
    .eq('id', productId)
    .eq('seller_id', user.id)

  revalidatePath('/seller/listings')
  revalidatePath('/seller/dashboard')
  revalidatePath('/seller/store')
  revalidatePath('/products')
  revalidatePath('/feed')
}

export async function deleteSellerListing(productId: string): Promise<void> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) return

  const adminDb = getAdminDb()
  await adminDb
    .from('products')
    .delete()
    .eq('id', productId)
    .eq('seller_id', user.id)

  revalidatePath('/seller/listings')
  revalidatePath('/seller/dashboard')
  revalidatePath('/seller/store')
  revalidatePath('/products')
  revalidatePath('/feed')
}

// Compatibility exports for any legacy callers
export async function deleteListing(productId: string): Promise<void> {
  await deleteSellerListing(productId)
}
export async function markAsSold(productId: string): Promise<void> {
  await toggleSellerListingStatus(productId, 'sold')
}
