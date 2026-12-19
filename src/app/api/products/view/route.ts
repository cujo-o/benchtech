import { NextResponse } from 'next/server'
import crypto from 'crypto'
import { getAdminDb } from '@/lib/supabase/admin'

export const dynamic = 'force-dynamic'

const BOT_UA_PATTERN =
  /bot|crawl|spider|slurp|mediapartners|lighthouse|headless|phantom|selenium|playwright|puppeteer|wget|curl|python-requests|axios|go-http-client|scrapy|facebookexternalhit/i

// Rolling 30-minute in-memory dedupe cache to prevent rapid refresh inflation
const RECENT_VIEW_TTL_MS = 30 * 60 * 1000
const recentViews = new Map<string, number>()

function pruneStale(now: number) {
  if (recentViews.size < 2000) return
  for (const [k, exp] of recentViews.entries()) {
    if (exp <= now) recentViews.delete(k)
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as { productId?: string }
    const productId = String(body.productId || '').trim()

    if (!productId || productId.length > 64) {
      return NextResponse.json({ counted: false, reason: 'invalid_product' }, { status: 400 })
    }

    const userAgent = req.headers.get('user-agent') || ''
    if (!userAgent || BOT_UA_PATTERN.test(userAgent)) {
      return NextResponse.json({ counted: false, reason: 'automated_traffic_filtered' })
    }

    const forwarded =
      req.headers.get('x-vercel-forwarded-for') ||
      req.headers.get('x-real-ip') ||
      req.headers.get('x-forwarded-for') ||
      '127.0.0.1'
    const ip = forwarded.split(',')[0].trim()

    const shortKey = crypto
      .createHash('sha256')
      .update(`${ip}|${userAgent}|${productId}`)
      .digest('hex')
      .slice(0, 16)

    const cookieName = `bt_pv_${shortKey}`
    const cookieHeader = req.headers.get('cookie') || ''
    const now = Date.now()
    pruneStale(now)

    const alreadySeenInCookie = cookieHeader.includes(`${cookieName}=1`)
    const memExpiry = recentViews.get(shortKey) || 0
    if (alreadySeenInCookie || memExpiry > now) {
      return NextResponse.json({ counted: false, reason: 'deduplicated_within_window' })
    }

    recentViews.set(shortKey, now + RECENT_VIEW_TTL_MS)

    const adminDb = getAdminDb()
    const { error: rpcErr } = await adminDb.rpc('increment_product_views', {
      p_id: productId,
    })

    if (rpcErr) {
      // Safe fallback increment if RPC is unavailable
      const { data: prod } = await adminDb
        .from('products')
        .select('views')
        .eq('id', productId)
        .maybeSingle()
      if (prod) {
        await adminDb
          .from('products')
          .update({ views: Number(prod.views || 0) + 1 })
          .eq('id', productId)
      }
    }

    const res = NextResponse.json({ counted: true })
    res.cookies.set(cookieName, '1', {
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 1800,
      path: '/',
    })
    return res
  } catch {
    return NextResponse.json({ counted: false }, { status: 200 })
  }
}
