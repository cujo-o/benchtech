export interface ActiveDealPricing {
  hasActiveDeal: boolean
  currentPrice: number
  originalPrice: number | null
  discountPercent: number
  amountSaved: number
  expiresAt: string | null
  expiresLabel: string | null
  promoNote: string | null
}

/**
 * Computes verified promotional pricing from a product's selling price and specs.
 * Safeguards:
 * - Requires original_price strictly greater than current selling price.
 * - Rejects inflated / unrealistic discounts (> 80% off or < 1% off).
 * - Automatically treats expired promotions as inactive (never shows expired promos as active).
 */
export function getActiveDealPricing(
  price: number | string | null | undefined,
  specs?: Record<string, unknown> | null,
  nowDate: Date = new Date()
): ActiveDealPricing {
  const currentPrice = Math.max(0, Math.round(Number(price || 0)))
  const rawOriginal = specs ? Number(specs.original_price || 0) : 0
  const originalPrice = Number.isFinite(rawOriginal) ? Math.round(rawOriginal) : 0
  const expiresRaw = specs?.promo_expires_at ? String(specs.promo_expires_at).trim() : ''
  const promoNote = specs?.promo_note ? String(specs.promo_note).trim() : null

  if (currentPrice <= 0 || originalPrice <= currentPrice) {
    return {
      hasActiveDeal: false,
      currentPrice,
      originalPrice: null,
      discountPercent: 0,
      amountSaved: 0,
      expiresAt: null,
      expiresLabel: null,
      promoNote: null,
    }
  }

  let expiresAt: string | null = null
  let expiresLabel: string | null = null

  if (expiresRaw) {
    const parsed = new Date(expiresRaw)
    if (Number.isNaN(parsed.getTime()) || parsed.getTime() <= nowDate.getTime()) {
      // Expired or invalid expiry timestamp — immediately stop displaying as active
      return {
        hasActiveDeal: false,
        currentPrice,
        originalPrice: null,
        discountPercent: 0,
        amountSaved: 0,
        expiresAt: null,
        expiresLabel: null,
        promoNote: null,
      }
    }
    expiresAt = parsed.toISOString()
    expiresLabel = parsed.toLocaleString('en-NG', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  }

  const amountSaved = originalPrice - currentPrice
  const discountPercent = Math.round((amountSaved / originalPrice) * 100)

  if (discountPercent < 1 || discountPercent > 80) {
    return {
      hasActiveDeal: false,
      currentPrice,
      originalPrice: null,
      discountPercent: 0,
      amountSaved: 0,
      expiresAt: null,
      expiresLabel: null,
      promoNote: null,
    }
  }

  return {
    hasActiveDeal: true,
    currentPrice,
    originalPrice,
    discountPercent,
    amountSaved,
    expiresAt,
    expiresLabel,
    promoNote,
  }
}
