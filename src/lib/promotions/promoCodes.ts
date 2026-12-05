import { getAdminDb } from '@/lib/supabase/admin'

export interface PromoValidationInput {
  code: string
  userId: string
  subtotal: number
  deliveryFee: number
  items: Array<{ id: string; seller_id: string; price: number; quantity: number }>
}

export interface PromoValidationResult {
  valid: boolean
  code?: string
  discountAmount: number
  freeDelivery?: boolean
  label?: string
  error?: string
}

export async function validatePromoCodeServer(
  input: PromoValidationInput
): Promise<PromoValidationResult> {
  const code = (input.code || '').trim().toUpperCase()
  if (!code) {
    return { valid: false, discountAmount: 0, error: 'Enter a promo code.' }
  }

  const adminDb = getAdminDb()
  const now = new Date()

  // 1. Check if this user already redeemed this promo code
  const { data: priorRedemption } = await adminDb
    .from('audit_events')
    .select('id')
    .eq('actor_id', input.userId)
    .eq('action', 'promo_code_redeemed')
    .eq('target_id', code)
    .limit(1)
    .maybeSingle()

  if (priorRedemption) {
    return {
      valid: false,
      discountAmount: 0,
      error: 'You have already redeemed this promo code.',
    }
  }

  // 2. Check Seller Scheduled Promo Codes (from Advanced Promotion Scheduler)
  const { data: sellerPromos } = await adminDb
    .from('audit_events')
    .select('id, actor_id, metadata, result, created_at')
    .eq('action', 'seller_scheduled_promotion')
    .neq('result', 'cancelled')
    .order('created_at', { ascending: false })
    .limit(200)

  for (const row of sellerPromos || []) {
    const meta = (row.metadata || {}) as Record<string, unknown>
    if (String(meta.promoType || '') !== 'promo_code') continue
    if (String(meta.promoCode || '').trim().toUpperCase() !== code) continue

    const startsAt = meta.startsAt ? new Date(String(meta.startsAt)) : null
    const endsAt = meta.endsAt ? new Date(String(meta.endsAt)) : null
    if (startsAt && now < startsAt) {
      return {
        valid: false,
        discountAmount: 0,
        error: 'This promo code is not active yet.',
      }
    }
    if (endsAt && now > endsAt) {
      return {
        valid: false,
        discountAmount: 0,
        error: 'This promo code has expired.',
      }
    }

    const usageLimit = Number(meta.usageLimit || 0)
    if (usageLimit > 0) {
      const { count } = await adminDb
        .from('audit_events')
        .select('id', { count: 'exact', head: true })
        .eq('action', 'promo_code_redeemed')
        .eq('target_id', code)

      if ((count || 0) >= usageLimit) {
        return {
          valid: false,
          discountAmount: 0,
          error: 'This promo code has reached its redemption limit.',
        }
      }
    }

    const eligibleProductIds = Array.isArray(meta.productIds)
      ? (meta.productIds as string[])
      : []
    const sellerItems = input.items.filter(
      (item) =>
        item.seller_id === row.actor_id &&
        (eligibleProductIds.length === 0 || eligibleProductIds.includes(item.id))
    )

    if (sellerItems.length === 0) {
      return {
        valid: false,
        discountAmount: 0,
        error: 'This promo code does not apply to items in your cart.',
      }
    }

    const eligibleSubtotal = sellerItems.reduce(
      (sum, it) => sum + it.price * it.quantity,
      0
    )
    const minSpend = Number(meta.minOrderAmount || 0)
    if (minSpend > 0 && eligibleSubtotal < minSpend) {
      return {
        valid: false,
        discountAmount: 0,
        error: `Minimum spend of ₦${minSpend.toLocaleString()} on eligible items required.`,
      }
    }

    const discountType = String(meta.discountType || 'fixed')
    const discountValue = Math.max(0, Number(meta.discountValue || 0))
    const rawDiscount =
      discountType === 'percentage'
        ? Math.round((eligibleSubtotal * Math.min(80, discountValue)) / 100)
        : discountValue

    const discountAmount = Math.min(eligibleSubtotal, Math.max(0, rawDiscount))
    return {
      valid: true,
      code,
      discountAmount,
      label:
        String(meta.title || '') ||
        (discountType === 'percentage'
          ? `${discountValue}% Off Store Promo`
          : `₦${discountAmount.toLocaleString()} Off Store Promo`),
    }
  }

  // 3. Check User's TechSpin Won Vouchers (stored in audit_events)
  const { data: spinWins } = await adminDb
    .from('audit_events')
    .select('metadata, created_at')
    .eq('actor_id', input.userId)
    .eq('action', 'techspin_reward_won')
    .order('created_at', { ascending: false })
    .limit(30)

  for (const win of spinWins || []) {
    const meta = (win.metadata || {}) as Record<string, unknown>
    if (String(meta.code || '').trim().toUpperCase() !== code) continue

    const expiresAt = meta.expires_at ? new Date(String(meta.expires_at)) : null
    if (expiresAt && now > expiresAt) {
      return {
        valid: false,
        discountAmount: 0,
        error: 'This reward voucher has expired.',
      }
    }

    const prizeType = String(meta.prize_type || 'discount')
    const value = Math.max(0, Number(meta.value || 0))
    if (prizeType === 'free_delivery') {
      return {
        valid: true,
        code,
        discountAmount: input.deliveryFee,
        freeDelivery: true,
        label: String(meta.label || 'Free Abuja Delivery Voucher'),
      }
    }
    const discountAmount = Math.min(input.subtotal, value)
    if (discountAmount > 0) {
      return {
        valid: true,
        code,
        discountAmount,
        label: String(meta.label || `₦${discountAmount.toLocaleString()} Reward Voucher`),
      }
    }
  }

  return {
    valid: false,
    discountAmount: 0,
    error: 'Invalid or expired promo code.',
  }
}
