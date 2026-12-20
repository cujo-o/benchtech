import { revalidatePath } from 'next/cache'
import { getAdminDb, isProSellerProfile } from '@/lib/supabase/admin'
import { getPlatformPolicyConfig } from '@/lib/platformSettings'
import {
  calculateOrderSplit,
  recordOrderPaymentCaptureLedger,
} from '@/lib/finance/calculator'
import { deductOrderInventoryStock } from '@/lib/inventory/stockSafety'
import { sendOrderStatusNotificationEmail } from '@/lib/notifications/orderEmail'

export interface PaystackTransactionData {
  reference: string
  status?: string
  amount?: number // kobo
  currency?: string
  channel?: string
  paid_at?: string
  customer?: {
    email?: string
  }
  metadata?: Record<string, unknown>
}

export interface SettlementResult {
  verified: boolean
  purpose?: string
  alreadyProcessed?: boolean
  creditedAmount?: number
  orderId?: string
  orderNumber?: string
  orderIds?: string[]
  message?: string
}

interface VerifiedMetadataItem {
  id: string
  title?: string
  price: number
  quantity: number
  seller_id: string
  image?: string | null
  condition?: string | null
}

function generateOrderNumber(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  const suffix = Math.floor(1000 + Math.random() * 9000)
  return `SB${y}${m}${d}-${suffix}`
}

function generateHandoverOtp(): string {
  return String(Math.floor(100000 + Math.random() * 900000))
}

/**
 * Shared idempotent server-side settlement engine for all Paystack transactions:
 * - ad_wallet_topup
 * - seller_subscription (pro / pro_max)
 * - techpass_buyer
 * - marketplace_order (single or multi-seller split checkout)
 */
export async function settlePaystackTransaction(
  tx: PaystackTransactionData,
  actingUserId?: string
): Promise<SettlementResult> {
  const reference = String(tx?.reference || '').trim()
  if (!reference) {
    return { verified: false, message: 'Missing transaction reference.' }
  }

  if (tx.status && tx.status !== 'success') {
    return {
      verified: false,
      message: `Transaction status is ${tx.status}, not success.`,
    }
  }

  const paidAmountNaira = Math.round(Number(tx.amount || 0) / 100)
  if (paidAmountNaira <= 0) {
    return { verified: false, message: 'Invalid transaction amount.' }
  }

  const meta = (tx.metadata || {}) as Record<string, unknown>
  const purpose = String(meta.purpose || 'marketplace_order')
  const adminDb = getAdminDb()
  const now = new Date().toISOString()

  /* =========================================================================
     0. ATOMIC PAYSTACK REFERENCE LOCK (Prevents webhook vs redirect race!)
        Uses the live UNIQUE constraint `payment_records_paystack_reference_key`.
        If two requests arrive in the same millisecond, Postgres rejects the
        second INSERT with code 23505 before any wallet credit or order insert.
     ========================================================================= */
  const lockUserId =
    String(meta.buyer_id || meta.seller_id || actingUserId || '').trim() || null

  let acquiredLock = false
  if (lockUserId) {
    const { error: lockErr } = await adminDb.from('payment_records').insert({
      paystack_reference: reference,
      user_id: lockUserId,
      payment_purpose: purpose,
      amount: paidAmountNaira,
      currency: 'NGN',
      status: 'processing',
      channel: tx.channel || 'paystack',
      created_at: now,
      updated_at: now,
    })

    if (lockErr) {
      if (lockErr.code === '23505') {
        // Another concurrent request already claimed or settled this exact Paystack reference.
        if (purpose === 'marketplace_order') {
          let existingOrders = (
            await adminDb
              .from('orders')
              .select('id, order_number')
              .eq('payment_reference', reference)
          ).data

          // Brief wait if the winning request is still inserting order rows
          if (!existingOrders || existingOrders.length === 0) {
            await new Promise((r) => setTimeout(r, 350))
            existingOrders = (
              await adminDb
                .from('orders')
                .select('id, order_number')
                .eq('payment_reference', reference)
            ).data
          }

          return {
            verified: true,
            purpose: 'marketplace_order',
            alreadyProcessed: true,
            orderId: existingOrders?.[0]?.id,
            orderNumber: existingOrders?.[0]?.order_number || undefined,
            orderIds: (existingOrders || []).map((o) => o.id),
          }
        }

        return {
          verified: true,
          purpose,
          alreadyProcessed: true,
          creditedAmount: paidAmountNaira,
        }
      }
      // Non-unique lock error (e.g. FK constraint): fall through to purpose-specific idempotency checks
    } else {
      acquiredLock = true
    }
  }

  const releaseProcessingLock = async () => {
    if (!acquiredLock) return
    try {
      await adminDb
        .from('payment_records')
        .delete()
        .eq('paystack_reference', reference)
        .eq('status', 'processing')
    } catch {}
  }

  /* =========================================================================
     1. AD WALLET TOP-UP
     ========================================================================= */
  if (purpose === 'ad_wallet_topup') {
    const sellerId = String(meta.seller_id || actingUserId || '').trim()
    if (!sellerId) {
      return { verified: false, purpose, message: 'Missing seller_id for wallet top-up.' }
    }

    const [{ data: existingTx }, { data: existingAudit }] = await Promise.all([
      adminDb
        .from('ad_wallet_transactions')
        .select('id, amount')
        .eq('reference', reference)
        .maybeSingle(),
      adminDb
        .from('audit_events')
        .select('id')
        .eq('action', 'ad_wallet_topup_settled')
        .eq('target_id', reference)
        .maybeSingle(),
    ])

    if (existingTx || existingAudit) {
      return {
        verified: true,
        purpose,
        alreadyProcessed: true,
        creditedAmount: Number(existingTx?.amount || paidAmountNaira),
      }
    }

    const { data: wallet } = await adminDb
      .from('ad_wallets')
      .select('balance, total_spent')
      .eq('seller_id', sellerId)
      .maybeSingle()

    const currentBalance = Number(wallet?.balance || 0)
    const nextBalance = currentBalance + paidAmountNaira

    await adminDb.from('ad_wallets').upsert(
      {
        seller_id: sellerId,
        balance: nextBalance,
        total_spent: Number(wallet?.total_spent || 0),
        updated_at: now,
      },
      { onConflict: 'seller_id' }
    )

    try {
      await adminDb.from('ad_wallet_transactions').insert({
        seller_id: sellerId,
        reference,
        amount: paidAmountNaira,
        created_at: now,
      })
    } catch {}

    try {
      await adminDb.from('payment_records').upsert(
        {
          paystack_reference: reference,
          user_id: sellerId,
          payment_purpose: 'ad_wallet_topup',
          plan_tier: null,
          amount: paidAmountNaira,
          currency: 'NGN',
          status: 'paid',
          channel: tx.channel || 'paystack',
          created_at: now,
          updated_at: now,
        },
        { onConflict: 'paystack_reference' }
      )
    } catch {}

    await adminDb.from('audit_events').insert({
      actor_id: sellerId,
      action: 'ad_wallet_topup_settled',
      target_type: 'ad_wallet',
      target_id: reference,
      result: 'completed',
      metadata: { seller_id: sellerId, amount: paidAmountNaira, reference },
    })

    revalidatePath('/seller/wallet')
    revalidatePath('/seller/promotions')
    revalidatePath('/seller/listings')
    revalidatePath('/seller/listings/new')
    return {
      verified: true,
      purpose,
      alreadyProcessed: false,
      creditedAmount: paidAmountNaira,
    }
  }

  /* =========================================================================
     1B. PREPAID LISTING CREDIT PACK — Strictly idempotent!
     ========================================================================= */
  if (purpose === 'listing_credit_pack') {
    const sellerId = String(meta.seller_id || actingUserId || '').trim()
    if (!sellerId) {
      return {
        verified: false,
        purpose,
        message: 'Missing seller_id for listing credit pack.',
      }
    }

    const creditsToAdd = Math.max(1, Math.floor(Number(meta.credits || 0)))
    const { data: existingPacks } = await adminDb
      .from('audit_events')
      .select('id, metadata')
      .eq('action', 'listing_credit_pack_settled')
      .eq('target_id', sellerId)
      .order('created_at', { ascending: false })
      .limit(100)

    const alreadySettled = (existingPacks || []).some(
      (ev) => String((ev.metadata as Record<string, unknown> | null)?.reference || '') === reference
    )

    if (alreadySettled) {
      return {
        verified: true,
        purpose,
        alreadyProcessed: true,
        creditedAmount: creditsToAdd,
      }
    }

    const policy = await getPlatformPolicyConfig()
    const unitFee = Math.max(50, Math.round(policy.extraListingFeeNaira || 250))
    const expectedPackTotal = creditsToAdd * unitFee
    if (paidAmountNaira + 1 < expectedPackTotal) {
      return {
        verified: false,
        purpose,
        message: `Underpaid listing pack detected (paid ₦${paidAmountNaira.toLocaleString()}, expected ₦${expectedPackTotal.toLocaleString()}).`,
      }
    }

    await adminDb.from('audit_events').insert({
      actor_id: sellerId,
      action: 'listing_credit_pack_settled',
      target_type: 'listing_credits',
      target_id: sellerId,
      result: 'completed',
      metadata: {
        seller_id: sellerId,
        credits_added: creditsToAdd,
        unit_fee_naira: unitFee,
        amount_paid: paidAmountNaira,
        reference,
        settled_at: now,
      },
    })

    // Sync cached listing_credits column on profile for quick admin visibility
    const { data: prof } = await adminDb
      .from('profiles')
      .select('listing_credits')
      .eq('id', sellerId)
      .maybeSingle()

    await adminDb
      .from('profiles')
      .update({
        listing_credits: Number(prof?.listing_credits || 0) + creditsToAdd,
        updated_at: now,
      })
      .eq('id', sellerId)

    try {
      await adminDb.from('payment_records').upsert(
        {
          paystack_reference: reference,
          user_id: sellerId,
          payment_purpose: 'listing_credit_pack',
          plan_tier: `${creditsToAdd}_credits`,
          amount: paidAmountNaira,
          currency: 'NGN',
          status: 'paid',
          channel: tx.channel || 'paystack',
          created_at: now,
          updated_at: now,
        },
        { onConflict: 'paystack_reference' }
      )
    } catch {}

    revalidatePath('/seller/wallet')
    revalidatePath('/seller/listings')
    revalidatePath('/seller/listings/new')
    revalidatePath('/seller/bulk-upload')
    revalidatePath('/admin/techpass')

    return {
      verified: true,
      purpose,
      alreadyProcessed: false,
      creditedAmount: creditsToAdd,
    }
  }

  /* =========================================================================
     2. SELLER SUBSCRIPTION (PRO / PRO MAX) — Strictly idempotent!
     ========================================================================= */
  if (purpose === 'seller_subscription') {
    const sellerId = String(meta.seller_id || actingUserId || '').trim()
    if (!sellerId) {
      return { verified: false, purpose, message: 'Missing seller_id for subscription.' }
    }

    const { data: existingSub } = await adminDb
      .from('audit_events')
      .select('id')
      .eq('action', 'seller_subscription_settled')
      .eq('target_id', reference)
      .maybeSingle()

    if (existingSub) {
      return { verified: true, purpose, alreadyProcessed: true }
    }

    const requestedPlan = String(meta.plan_key || meta.plan || 'pro').toLowerCase()
    const isProMax = requestedPlan === 'pro_max'
    const minRequired = isProMax ? 12000 : 5000

    if (paidAmountNaira < minRequired) {
      return {
        verified: false,
        purpose,
        message: `Paid amount (₦${paidAmountNaira.toLocaleString()}) is below required ₦${minRequired.toLocaleString()} plan fee.`,
      }
    }

    const planKey = isProMax ? 'pro_max' : 'pro'
    const giftedListings = isProMax ? 75 : 25
    const promoCredits = isProMax ? 5000 : 2500

    const { data: currentSellerProfile } = await adminDb
      .from('profiles')
      .select('subscription_expires_at')
      .eq('id', sellerId)
      .maybeSingle()

    const currentExpiryMs = currentSellerProfile?.subscription_expires_at
      ? new Date(currentSellerProfile.subscription_expires_at).getTime()
      : 0
    const baseMs =
      Number.isFinite(currentExpiryMs) && currentExpiryMs > Date.now()
        ? currentExpiryMs
        : Date.now()
    const nextExpiryIso = new Date(
      baseMs + 30 * 24 * 60 * 60 * 1000
    ).toISOString()

    await adminDb
      .from('profiles')
      .update({
        seller_plan: planKey,
        subscription_tier: 'pro',
        subscription_plan: isProMax ? 'pro_max' : 'professional',
        subscription_expires_at: nextExpiryIso,
        max_listings: 9999,
        listing_credits: giftedListings,
        max_images_per_listing: isProMax ? 25 : 20,
        updated_at: now,
      })
      .eq('id', sellerId)

    // Credit monthly promotional wallet bonus ONCE per unique reference
    const { data: existingWallet } = await adminDb
      .from('ad_wallets')
      .select('balance')
      .eq('seller_id', sellerId)
      .maybeSingle()

    await adminDb.from('ad_wallets').upsert(
      {
        seller_id: sellerId,
        balance: Number(existingWallet?.balance || 0) + promoCredits,
        updated_at: now,
      },
      { onConflict: 'seller_id' }
    )

    await adminDb.from('audit_events').insert({
      actor_id: sellerId,
      action: 'seller_subscription_settled',
      target_type: 'subscription',
      target_id: reference,
      result: planKey,
      metadata: {
        seller_id: sellerId,
        plan: planKey,
        paid_amount: paidAmountNaira,
        promo_credits: promoCredits,
        reference,
        settled_at: now,
      },
    })

    try {
      await adminDb.from('payment_records').upsert(
        {
          paystack_reference: reference,
          user_id: sellerId,
          payment_purpose: 'seller_subscription',
          plan_tier: planKey,
          amount: paidAmountNaira,
          currency: 'NGN',
          status: 'paid',
          channel: tx.channel || 'paystack',
          created_at: now,
          updated_at: now,
        },
        { onConflict: 'paystack_reference' }
      )
    } catch {}

    revalidatePath('/seller/subscription')
    revalidatePath('/seller/dashboard')
    revalidatePath('/seller/wallet')
    return {
      verified: true,
      purpose,
      alreadyProcessed: false,
      creditedAmount: promoCredits,
    }
  }

  /* =========================================================================
     3. BUYER TECHPASS MEMBERSHIP
     ========================================================================= */
  if (purpose === 'techpass_buyer') {
    const buyerId = String(meta.buyer_id || actingUserId || '').trim()
    if (!buyerId) {
      return { verified: false, purpose, message: 'Missing buyer_id for TechPass.' }
    }

    const { data: existingTp } = await adminDb
      .from('audit_events')
      .select('id')
      .eq('action', 'buyer_techpass_activated')
      .eq('target_id', reference)
      .maybeSingle()

    if (existingTp) {
      return { verified: true, purpose, alreadyProcessed: true }
    }

    if (paidAmountNaira < 2500) {
      return {
        verified: false,
        purpose,
        message: 'Paid amount is below ₦2,500 TechPass monthly fee.',
      }
    }

    const expiresAt = new Date(
      Date.now() + 30 * 24 * 60 * 60 * 1000
    ).toISOString()

    await adminDb.from('audit_events').insert({
      actor_id: buyerId,
      action: 'buyer_techpass_activated',
      target_type: 'techpass',
      target_id: reference,
      result: 'active',
      metadata: {
        buyer_id: buyerId,
        amount_paid: paidAmountNaira,
        reference,
        activated_at: now,
        expires_at: expiresAt,
      },
    })

    try {
      await adminDb.from('payment_records').upsert(
        {
          paystack_reference: reference,
          user_id: buyerId,
          payment_purpose: 'techpass_buyer',
          plan_tier: 'techpass',
          amount: paidAmountNaira,
          currency: 'NGN',
          status: 'paid',
          channel: tx.channel || 'paystack',
          created_at: now,
          updated_at: now,
        },
        { onConflict: 'paystack_reference' }
      )
    } catch {}

    revalidatePath('/subscription')
    revalidatePath('/checkout')
    return { verified: true, purpose, alreadyProcessed: false }
  }

  /* =========================================================================
     4. MARKETPLACE HARDWARE ORDER (Single or Multi-Seller Split)
     ========================================================================= */
  const { data: existingOrders } = await adminDb
    .from('orders')
    .select('id, order_number')
    .eq('payment_reference', reference)

  if (existingOrders && existingOrders.length > 0) {
    return {
      verified: true,
      purpose: 'marketplace_order',
      alreadyProcessed: true,
      orderId: existingOrders[0].id,
      orderNumber: existingOrders[0].order_number || undefined,
      orderIds: existingOrders.map((o) => o.id),
    }
  }

  const buyerId = String(meta.buyer_id || actingUserId || '').trim()
  if (!buyerId) {
    return { verified: false, purpose, message: 'Missing buyer_id on order payment.' }
  }

  const rawItems = Array.isArray(meta.items)
    ? (meta.items as VerifiedMetadataItem[])
    : []

  if (rawItems.length === 0) {
    return { verified: false, purpose, message: 'No verified order items found in payment metadata.' }
  }

  // Re-fetch authoritative product records & seller profiles from DB
  const productIds = Array.from(new Set(rawItems.map((i) => String(i.id))))
  const [{ data: dbProducts }, policy] = await Promise.all([
    adminDb
      .from('products')
      .select('id, title, price, seller_id, specs, status, images, condition')
      .in('id', productIds),
    getPlatformPolicyConfig(),
  ])

  const productMap = new Map<string, (NonNullable<typeof dbProducts>)[number]>()
  for (const p of dbProducts || []) productMap.set(p.id, p)

  // Group items by seller_id so multi-seller carts become separate orders
  const sellerGroups = new Map<string, VerifiedMetadataItem[]>()
  let expectedSubtotal = 0

  for (const item of rawItems) {
    const dbProd = productMap.get(String(item.id))
    const unitPrice = dbProd ? Number(dbProd.price) : Number(item.price || 0)
    const sellerId = dbProd ? dbProd.seller_id : String(item.seller_id || '')
    const qty = Math.max(1, Math.floor(Number(item.quantity || 1)))

    if (!sellerId || unitPrice <= 0) continue

    expectedSubtotal += unitPrice * qty
    const group = sellerGroups.get(sellerId) || []
    group.push({
      id: String(item.id),
      title: dbProd?.title || item.title || 'Hardware Device',
      price: unitPrice,
      quantity: qty,
      seller_id: sellerId,
      image:
        (Array.isArray(dbProd?.images) && dbProd.images[0]) ||
        item.image ||
        null,
      condition: dbProd?.condition || item.condition || null,
    })
    sellerGroups.set(sellerId, group)
  }

  if (sellerGroups.size === 0) {
    return {
      verified: false,
      purpose,
      message: 'Could not resolve valid products for this order.',
    }
  }

  const deliveryMethod =
    String(meta.delivery_method || 'delivery') === 'pickup'
      ? 'pickup'
      : 'delivery'
  const deliveryFeeTotal =
    deliveryMethod === 'delivery' ? Math.max(0, Number(meta.delivery_fee || 0)) : 0
  const discountTotal = Math.max(0, Number(meta.discount_amount || 0))
  const expectedTotal = Math.max(100, expectedSubtotal + deliveryFeeTotal - discountTotal)

  // Reject underpaid tampered transactions (allow ₦1 rounding buffer)
  if (paidAmountNaira + 1 < expectedTotal) {
    return {
      verified: false,
      purpose,
      message: `Underpaid transaction detected (paid ₦${paidAmountNaira.toLocaleString()}, expected ₦${expectedTotal.toLocaleString()}).`,
    }
  }

  const sellerIds = Array.from(sellerGroups.keys())
  const { data: sellerProfiles } = await adminDb
    .from('profiles')
    .select('id, seller_plan, subscription_tier, subscription_plan')
    .in('id', sellerIds)

  const sellerProfileMap = new Map<string, Record<string, unknown>>()
  for (const sp of sellerProfiles || []) {
    sellerProfileMap.set(sp.id, sp as Record<string, unknown>)
  }

  const createdOrderIds: string[] = []
  let firstOrderNumber = ''
  let groupIndex = 0

  for (const [sellerId, groupItems] of sellerGroups.entries()) {
    const groupSubtotal = groupItems.reduce(
      (sum, i) => sum + i.price * i.quantity,
      0
    )
    // Assign delivery fee to the primary order group (or evenly if needed)
    const groupDeliveryFee = groupIndex === 0 ? deliveryFeeTotal : 0
    const groupDiscountShare =
      expectedSubtotal > 0
        ? Math.round((groupSubtotal / expectedSubtotal) * discountTotal)
        : 0
    const groupGross = Math.max(
      100,
      groupSubtotal + groupDeliveryFee - groupDiscountShare
    )

    const sellerProf = sellerProfileMap.get(sellerId)
    const isPro = isProSellerProfile(sellerProf)

    // Item 7: Check for a single qualifying Promote-a-Product ad attribution within attributionWindowDays
    let attributedAd: {
      campaignId: string
      productId: string
      adEventId: string
      adRatePercentage: number
    } | null = null

    try {
      const groupProdIds = groupItems.map((gi) => gi.id)
      const windowStart = new Date(
        Date.now() - (policy.attributionWindowDays || 7) * 24 * 60 * 60 * 1000
      ).toISOString()

      const { data: activePromos } = await adminDb
        .from('ad_campaigns')
        .select('id, ad_rate_percentage, ad_campaign_products!inner(product_id)')
        .eq('seller_id', sellerId)
        .eq('type', 'promote_product')
        .eq('status', 'active')
        .in('ad_campaign_products.product_id', groupProdIds)

      const promoCampaignIds = (activePromos || []).map((c: any) => String(c.id))
      if (promoCampaignIds.length > 0) {
        const { data: adEv } = await adminDb
          .from('ad_events')
          .select('id, campaign_id, product_id')
          .in('campaign_id', promoCampaignIds)
          .in('product_id', groupProdIds)
          .eq('is_valid', true)
          .in('event_type', ['click', 'view', 'add_to_cart'])
          .gte('created_at', windowStart)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle()

        if (adEv) {
          const matchedCamp = (activePromos || []).find(
            (c: any) => String(c.id) === String(adEv.campaign_id)
          )
          attributedAd = {
            campaignId: String(adEv.campaign_id),
            productId: String(adEv.product_id),
            adEventId: String(adEv.id),
            adRatePercentage: Number(
              matchedCamp?.ad_rate_percentage || policy.promoteAdFeeRate || 2.5
            ),
          }
        }
      }
    } catch {}

    const split = calculateOrderSplit({
      amount: groupGross,
      deliveryFee: groupDeliveryFee,
      deliveryPartnerSplitPercent: policy.deliveryPartnerSplitPercent,
      isProSeller: isPro,
      isAttributedAd: Boolean(attributedAd),
      standardCommissionRate: policy.standardCommissionRate,
      proCommissionRate: policy.proCommissionRate,
      promoteAdFeeRate: attributedAd?.adRatePercentage || policy.promoteAdFeeRate,
    })

    const orderNumber = generateOrderNumber()
    if (!firstOrderNumber) firstOrderNumber = orderNumber
    const handoverOtp = generateHandoverOtp()
    const leadItem = groupItems[0]

    const rawArea = String(meta.delivery_area || '').trim()
    const rawAddress = String(meta.delivery_address || '').trim()
    const combinedDeliveryArea = (
      rawAddress &&
      rawArea &&
      !rawAddress.toLowerCase().includes(rawArea.toLowerCase())
        ? `${rawAddress}, ${rawArea}`
        : rawAddress || rawArea || 'Abuja'
    ).slice(0, 240)

    const { data: insertedOrder, error: orderErr } = await adminDb
      .from('orders')
      .insert({
        order_number: orderNumber,
        buyer_id: buyerId,
        seller_id: sellerId,
        product_id: leadItem.id,
        amount: groupGross,
        total_amount: groupGross,
        marketplace_fee: split.marketplaceFee,
        ad_fee: split.adFee,
        seller_payout: split.netSellerPayout,
        payment_reference: reference,
        payment_status: 'verified',
        order_status: 'paid',
        status: 'paid',
        delivery_status: 'not_delivered',
        payout_status: 'on_hold',
        dispute_status: 'none',
        delivery_method: deliveryMethod,
        delivery_area: combinedDeliveryArea,
        buyer_notes: meta.buyer_notes ? String(meta.buyer_notes).slice(0, 500) : null,
        delivery_otp: handoverOtp,
        protection_days: policy.buyerProtectionDays,
        created_at: now,
        updated_at: now,
      })
      .select('id')
      .single()

    if (orderErr || !insertedOrder) {
      console.error('Failed to insert settled order:', orderErr)
      continue
    }

    createdOrderIds.push(insertedOrder.id)

    // Record auditable Promote-a-Product attribution (max 1 per order — prevents duplicate attribution)
    if (attributedAd && split.adFee > 0) {
      try {
        await adminDb.from('ad_attributions').insert({
          campaign_id: attributedAd.campaignId,
          product_id: attributedAd.productId,
          seller_id: sellerId,
          order_id: insertedOrder.id,
          ad_event_id: attributedAd.adEventId,
          gmv_amount: split.productSubtotal,
          ad_fee_percentage: attributedAd.adRatePercentage,
          ad_fee_charged: split.adFee,
          settled: true,
          created_at: now,
        })
      } catch {}
    }

    // Re-read live stock and decrement atomically with oversell flagging
    try {
      await deductOrderInventoryStock({
        orderId: insertedOrder.id,
        orderNumber,
        buyerId,
        items: groupItems.map((it) => ({
          id: it.id,
          title: it.title || 'Hardware Device',
          quantity: it.quantity,
        })),
      })
    } catch (stockErr) {
      console.error('Stock deduction warning:', stockErr)
    }

    // Record payment_records (once per Paystack reference) & financial_ledger entries
    if (groupIndex === 0) {
      try {
        await adminDb.from('payment_records').upsert(
          {
            paystack_reference: reference,
            user_id: buyerId,
            payment_purpose: 'marketplace_order',
            plan_tier: null,
            amount: paidAmountNaira,
            currency: 'NGN',
            status: 'paid',
            channel: tx.channel || 'paystack',
            created_at: now,
            updated_at: now,
          },
          { onConflict: 'paystack_reference' }
        )
      } catch {}
    }

    try {
      await recordOrderPaymentCaptureLedger({
        orderId: insertedOrder.id,
        buyerId,
        sellerId,
        split,
        paymentReference: reference,
      })
    } catch (ledgerErr) {
      console.error('Ledger write warning:', ledgerErr)
    }

    // Standardized Spec §26 event sequence + order_checkout_completed items archive
    await adminDb.from('audit_events').insert([
      {
        actor_id: buyerId,
        action: 'PAYMENT_VERIFIED',
        target_type: 'order',
        target_id: insertedOrder.id,
        result: 'paid',
        metadata: {
          order_number: orderNumber,
          payment_reference: reference,
          amount_paid: groupGross,
          channel: tx.channel || 'paystack',
        },
      },
      {
        actor_id: buyerId,
        action: 'order_checkout_completed',
        target_type: 'order',
        target_id: insertedOrder.id,
        result: 'paid',
        metadata: {
          order_number: orderNumber,
          payment_reference: reference,
          items: groupItems,
          delivery_area: rawArea || 'Abuja',
          delivery_address: combinedDeliveryArea,
          product_subtotal: split.productSubtotal,
          delivery_fee: split.deliveryFee,
          delivery_partner_earning: split.deliveryPartnerEarning,
          marketplace_fee: split.marketplaceFee,
          net_seller_payout: split.netSellerPayout,
          promo_code: meta.promo_code || null,
          discount_amount: groupDiscountShare,
          buyer_notes: meta.buyer_notes || null,
        },
      },
    ])

    await sendOrderStatusNotificationEmail({
      recipientUserId: sellerId,
      orderId: insertedOrder.id,
      orderNumber,
      event: 'payment_confirmed_seller',
      subject: `New Paid Order ${orderNumber} — Confirm Availability Within 24 Hours`,
      headline: 'New Paid Order Received',
      summary:
        'A buyer has completed payment for your listing(s). Please confirm stock availability and prepare pre-dispatch evidence in Seller Orders within 24 hours.',
      ctaPath: '/seller/orders',
      ctaLabel: 'Open Seller Orders',
      details: [
        { label: 'Items', value: `${groupItems.length} product line(s)` },
        { label: 'Net Seller Payout', value: `₦${Number(split.netSellerPayout || 0).toLocaleString()}` },
        { label: 'Delivery Area', value: rawArea || 'Abuja' },
      ],
    })

    groupIndex += 1
  }

  // Record promo code redemption once so per-user single-use vouchers cannot be replayed
  if (meta.promo_code && createdOrderIds.length > 0) {
    await adminDb.from('audit_events').insert({
      actor_id: buyerId,
      action: 'promo_code_redeemed',
      target_type: 'promo_code',
      target_id: String(meta.promo_code).toUpperCase(),
      result: 'redeemed',
      metadata: {
        code: String(meta.promo_code).toUpperCase(),
        reference,
        discount_amount: discountTotal,
        order_ids: createdOrderIds,
      },
    })
  }

  revalidatePath('/orders')
  revalidatePath('/seller/orders')
  revalidatePath('/admin/orders')

  if (createdOrderIds.length === 0) {
    await releaseProcessingLock()
    return {
      verified: false,
      purpose,
      message: 'Payment succeeded but order creation encountered a database error. Please contact support with your reference.',
    }
  }

  try {
    await adminDb.from('payment_records').upsert(
      {
        paystack_reference: reference,
        user_id: buyerId,
        payment_purpose: 'marketplace_order',
        amount: paidAmountNaira,
        currency: 'NGN',
        status: 'paid',
        channel: tx.channel || 'paystack',
        updated_at: now,
      },
      { onConflict: 'paystack_reference' }
    )
  } catch {}

  return {
    verified: true,
    purpose: 'marketplace_order',
    alreadyProcessed: false,
    orderId: createdOrderIds[0],
    orderNumber: firstOrderNumber,
    orderIds: createdOrderIds,
  }
}
