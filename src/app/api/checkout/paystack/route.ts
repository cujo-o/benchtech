import { NextResponse } from 'next/server'
import { headers } from 'next/headers'
import { createClient } from '@/lib/supabase/server'
import { getAdminDb, sanitizeRedirectPath } from '@/lib/supabase/admin'
import { getPlatformPolicyConfig } from '@/lib/platformSettings'
import { validatePromoCodeServer } from '@/lib/promotions/promoCodes'

async function getOrigin() {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL
  if (siteUrl && siteUrl.startsWith('http')) {
    return siteUrl.replace(/\/$/, '')
  }
  const h = await headers()
  const host = h.get('x-forwarded-host') || h.get('host')
  const proto = h.get('x-forwarded-proto') || (host?.includes('localhost') ? 'http' : 'https')
  if (host) return `${proto}://${host}`
  return 'https://shopbenchtech.com'
}

interface IncomingCartItem {
  id?: string
  quantity?: number
}

export async function POST(request: Request) {
  try {
    const secretKey = process.env.PAYSTACK_SECRET_KEY
    if (!secretKey) {
      return NextResponse.json(
        { error: 'Paystack payment gateway is not configured.' },
        { status: 500 }
      )
    }

    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json(
        { error: 'Authentication is required to initiate payment.' },
        { status: 401 }
      )
    }

    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
    const incomingMetadata = (body.metadata || {}) as Record<string, unknown>
    const purpose = String(incomingMetadata.purpose || 'marketplace_order')
    const email = String(body.email || user.email || '').trim()

    if (!email || !email.includes('@')) {
      return NextResponse.json(
        { error: 'A valid email address is required for payment receipts.' },
        { status: 400 }
      )
    }

    const origin = await getOrigin()
    const adminDb = getAdminDb()

    let authoritativeAmountNaira = 0
    let finalMetadata: Record<string, unknown> = {}
    let callbackPath = '/checkout/success'

    if (purpose === 'seller_subscription') {
      const planKey = String(
        incomingMetadata.plan_key || incomingMetadata.plan || 'pro'
      ).toLowerCase()
      const isProMax = planKey === 'pro_max'
      authoritativeAmountNaira = isProMax ? 12000 : 5000
      callbackPath = '/seller/subscription?payment=verifying'
      finalMetadata = {
        purpose: 'seller_subscription',
        seller_id: user.id,
        plan_key: isProMax ? 'pro_max' : 'pro',
        gifted_listings: isProMax ? 75 : 25,
        max_listings: 9999,
        max_images: isProMax ? 25 : 20,
        promo_credits: isProMax ? 5000 : 2500,
      }
    } else if (purpose === 'listing_credit_pack') {
      const requestedCredits = Math.floor(
        Number(incomingMetadata.credits || body.credits || 0)
      )
      const ALLOWED_PACKS = [5, 10, 20, 50, 100]
      if (!ALLOWED_PACKS.includes(requestedCredits)) {
        return NextResponse.json(
          { error: 'Please select a valid listing pack (5, 10, 20, 50, or 100 listings).' },
          { status: 400 }
        )
      }
      const policy = await getPlatformPolicyConfig()
      const unitFee = Math.max(50, Math.round(policy.extraListingFeeNaira || 250))
      authoritativeAmountNaira = requestedCredits * unitFee
      const customCallback = sanitizeRedirectPath(
        typeof body.callbackPath === 'string' ? body.callbackPath : '/seller/wallet',
        '/seller/wallet'
      )
      callbackPath = customCallback.startsWith('/seller')
        ? customCallback
        : '/seller/wallet'
      finalMetadata = {
        purpose: 'listing_credit_pack',
        seller_id: user.id,
        credits: requestedCredits,
        unit_fee_naira: unitFee,
      }
    } else if (purpose === 'techpass_buyer') {
      authoritativeAmountNaira = 2500
      callbackPath = '/subscription?payment=verifying'
      finalMetadata = {
        purpose: 'techpass_buyer',
        buyer_id: user.id,
        plan_key: 'techpass',
      }
    } else if (purpose === 'ad_wallet_topup') {
      const topup = Math.round(Number(body.amount || 0))
      if (!Number.isFinite(topup) || topup < 500 || topup > 5000000) {
        return NextResponse.json(
          { error: 'Wallet top-up must be between ₦500 and ₦5,000,000.' },
          { status: 400 }
        )
      }
      authoritativeAmountNaira = topup
      callbackPath = '/seller/wallet'
      finalMetadata = {
        purpose: 'ad_wallet_topup',
        seller_id: user.id,
        amount: topup,
      }
    } else {
      // MARKETPLACE HARDWARE ORDER — Strictly recompute prices & stock from DB!
      const rawItems = Array.isArray(incomingMetadata.items)
        ? (incomingMetadata.items as IncomingCartItem[])
        : []

      if (rawItems.length === 0) {
        return NextResponse.json(
          { error: 'Your cart is empty.' },
          { status: 400 }
        )
      }

      const itemIds = Array.from(
        new Set(rawItems.map((i) => String(i.id || '').trim()).filter(Boolean))
      )
      if (itemIds.length === 0) {
        return NextResponse.json(
          { error: 'Invalid cart items.' },
          { status: 400 }
        )
      }

      const [{ data: dbProducts }, policy, { data: techPassEvent }] =
        await Promise.all([
          adminDb
            .from('products')
            .select(
              'id, title, price, status, specs, condition, brand, images, seller_id'
            )
            .in('id', itemIds),
          getPlatformPolicyConfig(),
          adminDb
            .from('audit_events')
            .select('metadata')
            .eq('actor_id', user.id)
            .eq('action', 'buyer_techpass_activated')
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle(),
        ])

      const prodMap = new Map(
        (dbProducts || []).map((p) => [String(p.id), p])
      )

      const verifiedItems: Array<{
        id: string
        title: string
        price: number
        quantity: number
        image: string
        seller_id: string
        condition: string
        brand: string
      }> = []

      for (const reqItem of rawItems) {
        const id = String(reqItem.id || '').trim()
        const qty = Math.max(1, Math.min(20, Math.round(Number(reqItem.quantity || 1))))
        const dbProd = prodMap.get(id)

        if (!dbProd || dbProd.status !== 'published') {
          return NextResponse.json(
            {
              error: `One or more items in your cart are no longer available.`,
            },
            { status: 400 }
          )
        }

        const prodSpecs = (dbProd.specs || {}) as Record<string, unknown>
        const liveStock = Number(prodSpecs.stock_quantity ?? 1)
        if (liveStock < qty) {
          return NextResponse.json(
            {
              error: `"${dbProd.title}" only has ${liveStock} unit(s) left in stock.`,
            },
            { status: 400 }
          )
        }

        const unitPrice = Number(dbProd.price || 0)
        if (unitPrice <= 0) {
          return NextResponse.json(
            { error: `"${dbProd.title}" has an invalid price.` },
            { status: 400 }
          )
        }

        verifiedItems.push({
          id: String(dbProd.id),
          title: String(dbProd.title),
          price: unitPrice,
          quantity: qty,
          image: Array.isArray(dbProd.images) ? String(dbProd.images[0] || '') : '',
          seller_id: String(dbProd.seller_id || ''),
          condition: String(dbProd.condition || 'used'),
          brand: String(dbProd.brand || ''),
        })
      }

      const subtotal = verifiedItems.reduce(
        (sum, item) => sum + item.price * item.quantity,
        0
      )

      const deliveryMethod =
        String(incomingMetadata.delivery_method || 'delivery') === 'pickup'
          ? 'pickup'
          : 'delivery'

      const techPassMeta = (techPassEvent?.metadata || {}) as Record<string, unknown>
      const hasActiveTechPass = Boolean(
        techPassMeta.expires_at &&
          new Date(String(techPassMeta.expires_at)) > new Date()
      )

      const deliveryFee =
        deliveryMethod === 'delivery'
          ? hasActiveTechPass
            ? 0
            : policy.deliveryFeeNaira
          : 0

      // Validate optional promo code server-side
      let discountAmount = 0
      let appliedPromoCode: string | null = null
      const requestedCode = String(incomingMetadata.promo_code || '').trim()
      if (requestedCode) {
        const promoRes = await validatePromoCodeServer({
          code: requestedCode,
          userId: user.id,
          subtotal,
          deliveryFee,
          items: verifiedItems,
        })
        if (!promoRes.valid) {
          return NextResponse.json(
            { error: promoRes.error || 'Invalid promo code.' },
            { status: 400 }
          )
        }
        discountAmount = promoRes.discountAmount
        appliedPromoCode = promoRes.code || requestedCode.toUpperCase()
      }

      authoritativeAmountNaira = Math.max(
        100,
        subtotal + deliveryFee - discountAmount
      )

      finalMetadata = {
        purpose: 'marketplace_order',
        buyer_id: user.id,
        buyer_name: String(incomingMetadata.buyer_name || '').slice(0, 120),
        buyer_phone: String(incomingMetadata.buyer_phone || '').slice(0, 40),
        delivery_area: String(incomingMetadata.delivery_area || 'Abuja').slice(0, 80),
        delivery_address: String(incomingMetadata.delivery_address || '').slice(0, 240),
        delivery_method: deliveryMethod,
        delivery_fee: deliveryFee,
        promo_code: appliedPromoCode,
        discount_amount: discountAmount,
        buyer_notes: String(incomingMetadata.buyer_notes || '').slice(0, 400),
        items: verifiedItems,
      }
    }

    // Safely resolve callback URL to our own origin only
    let safeCallbackUrl = `${origin}${callbackPath}`
    if (typeof body.callbackUrl === 'string' && body.callbackUrl.trim()) {
      const rawCb = body.callbackUrl.trim()
      if (rawCb.startsWith('/')) {
        safeCallbackUrl = `${origin}${sanitizeRedirectPath(rawCb, callbackPath)}`
      } else {
        try {
          const parsed = new URL(rawCb)
          const expectedOrigin = new URL(origin).origin
          if (parsed.origin === expectedOrigin) {
            safeCallbackUrl = parsed.toString()
          }
        } catch {}
      }
    }

    const paystackRes = await fetch(
      'https://api.paystack.co/transaction/initialize',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${secretKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email,
          amount: Math.round(authoritativeAmountNaira * 100),
          callback_url: safeCallbackUrl,
          metadata: finalMetadata,
        }),
      }
    )

    const paystackData = await paystackRes.json()
    if (!paystackData.status || !paystackData.data?.authorization_url) {
      return NextResponse.json(
        {
          error:
            paystackData.message || 'Could not initialize Paystack checkout.',
        },
        { status: 400 }
      )
    }

    return NextResponse.json({
      authorization_url: paystackData.data.authorization_url,
      reference: paystackData.data.reference,
      amount: authoritativeAmountNaira,
    })
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Checkout initialization error.'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
