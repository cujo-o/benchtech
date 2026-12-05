import { stripSensitiveSpecs } from '@/lib/supabase/admin'

export function resolveFirstImage(images: unknown): string | null {
  if (!images) return null
  if (Array.isArray(images)) return images[0] ? String(images[0]) : null
  if (typeof images === 'string') {
    try {
      const parsed = JSON.parse(images)
      if (Array.isArray(parsed)) return parsed[0] ? String(parsed[0]) : null
    } catch {
      return images.startsWith('http') ? images : null
    }
  }
  return null
}

export interface HydratedOrderItem {
  id: string
  title: string
  price: number
  quantity: number
  condition: string
  brand: string
  model: string
  category: string
  image: string | null
  specs: Record<string, unknown>
  seller_id: string
  seller_name: string
  seller_district: string
  seller_verified: boolean
}

/**
 * Resolves all purchased products for an order from:
 * 1. order.order_items JSON column
 * 2. audit_events checkout manifest (hydrated with live product specs/images)
 * 3. Primary order.product + automatic price-remainder matching for legacy multi-item orders placed before manifest logging
 */
export function resolveOrderItemsForOrder(params: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  order: any
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  auditItems?: any[]
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  allCatalogProducts: any[]
}): HydratedOrderItem[] {
  const { order, auditItems, allCatalogProducts } = params

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const catalogMap = new Map<string, any>()
  for (const p of allCatalogProducts || []) {
    if (p?.id) catalogMap.set(p.id, p)
  }

  function formatFromCatalog(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    raw: any,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    fallbackSeller?: any
  ): HydratedOrderItem {
    const live = raw?.id ? catalogMap.get(raw.id) : null
    const source = live || raw || {}
    const sellerObj = Array.isArray(source.profiles)
      ? source.profiles[0]
      : source.profiles || fallbackSeller

    const mergedSpecs = stripSensitiveSpecs({
      ...(source.specs || {}),
      ...(raw?.specs || {}),
    })

    return {
      id: source.id || raw?.id || 'item',
      title: source.title || raw?.title || 'Hardware Device',
      price: Number(raw?.price ?? source.price ?? 0),
      quantity: Math.max(1, Number(raw?.quantity || 1)),
      condition: source.condition || raw?.condition || 'used',
      brand: source.brand || raw?.brand || '',
      model: source.model || String(mergedSpecs.model || '') || raw?.model || '',
      category: source.category || raw?.category || 'hardware',
      image:
        resolveFirstImage(source.images) ||
        resolveFirstImage(raw?.images) ||
        raw?.image ||
        null,
      specs: mergedSpecs,
      seller_id:
        source.seller_id || raw?.seller_id || order.seller_id || '',
      seller_name:
        sellerObj?.business_name ||
        sellerObj?.full_name ||
        raw?.seller_name ||
        order.seller?.business_name ||
        order.seller?.full_name ||
        'Verified Store',
      seller_district:
        sellerObj?.district ||
        raw?.seller_district ||
        order.seller?.district ||
        'Abuja',
      seller_verified: sellerObj?.tech_trust_status === 'verified',
    }
  }

  // 1. Check explicit order_items or audit_events items
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const explicitRaw: any[] =
    Array.isArray(order.order_items) && order.order_items.length > 0
      ? order.order_items
      : Array.isArray(auditItems) && auditItems.length > 0
      ? auditItems
      : []

  if (explicitRaw.length > 0) {
    return explicitRaw.map((item) => formatFromCatalog(item, order.seller))
  }

  // 2. Fallback: start with primary product on order
  const items: HydratedOrderItem[] = []
  const primaryProd =
    order.product || (order.product_id ? catalogMap.get(order.product_id) : null)

  if (primaryProd) {
    items.push(formatFromCatalog(primaryProd, order.seller))
  }

  // 3. Reconstruct additional items if order total exceeds primary product price
  //    (e.g. SB20261030-2817: ₦447,500 = ₦395,000 Dell Vostro + ₦50,000 Asahiflex + ₦2,500 delivery)
  const orderGross = Number(order.total_amount || order.amount || 0)
  const primaryPrice = items[0]?.price || 0

  if (orderGross > primaryPrice && primaryPrice > 0) {
    const candidateDeliveryFees = [2500, 3500, 5000, 0]
    const otherProducts = (allCatalogProducts || [])
      .filter((p) => p.id !== items[0]?.id && Number(p.price || 0) > 0)
      .sort((a, b) => {
        const aSameSeller = a.seller_id && a.seller_id === order.seller_id ? 1 : 0
        const bSameSeller = b.seller_id && b.seller_id === order.seller_id ? 1 : 0
        return bSameSeller - aSameSeller
      })

    let reconstructed = false

    for (const fee of candidateDeliveryFees) {
      const targetRem = orderGross - primaryPrice - fee
      if (targetRem <= 0) continue

      // 3a. Exact single additional product match
      const exactMatch = otherProducts.find(
        (p) => Number(p.price) === targetRem
      )
      if (exactMatch) {
        items.push(formatFromCatalog(exactMatch))
        reconstructed = true
        break
      }

      // 3b. Multiple units of the primary product itself
      if (targetRem % primaryPrice === 0) {
        const extraUnits = targetRem / primaryPrice
        if (extraUnits >= 1 && extraUnits <= 10) {
          items[0].quantity += extraUnits
          reconstructed = true
          break
        }
      }

      // 3c. Multiple units of another catalog product
      const multiMatch = otherProducts.find((p) => {
        const pPrice = Number(p.price)
        return pPrice > 0 && targetRem % pPrice === 0 && targetRem / pPrice <= 5
      })
      if (multiMatch) {
        items.push(
          formatFromCatalog({
            ...multiMatch,
            quantity: targetRem / Number(multiMatch.price),
          })
        )
        reconstructed = true
        break
      }

      // 3d. 2-product combination match (bounded to first 80 candidates)
      const bounded = otherProducts.slice(0, 80)
      for (let i = 0; i < bounded.length && !reconstructed; i++) {
        for (let j = i + 1; j < bounded.length; j++) {
          if (
            Number(bounded[i].price) + Number(bounded[j].price) ===
            targetRem
          ) {
            items.push(formatFromCatalog(bounded[i]))
            items.push(formatFromCatalog(bounded[j]))
            reconstructed = true
            break
          }
        }
      }
      if (reconstructed) break
    }
  }

  return items
}
