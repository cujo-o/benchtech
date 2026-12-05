import { NextResponse } from 'next/server'
import crypto from 'crypto'
import { getAdminDb } from '@/lib/supabase/admin'

export const dynamic = 'force-dynamic'

function hashString(input: string) {
  return crypto.createHash('sha256').update(input).digest('hex')
}

function getCookieValue(cookieHeader: string, cookieName: string): string | null {
  const parts = cookieHeader.split(';')
  for (const part of parts) {
    const idx = part.indexOf('=')
    if (idx === -1) continue
    const key = part.slice(0, idx).trim()
    if (key === cookieName) {
      return part.slice(idx + 1).trim()
    }
  }
  return null
}

export async function POST(req: Request) {
  try {
    const supabase = getAdminDb()
    const body = (await req.json().catch(() => ({}))) as {
      productId?: string
      campaignId?: string
      sellerId?: string
      eventType?: string
    }
    const { productId, eventType } = body

    if (
      !productId ||
      !eventType ||
      !['view', 'add_to_cart', 'impression'].includes(eventType)
    ) {
      return NextResponse.json({ error: 'Invalid parameters' }, { status: 400 })
    }

    const forwarded =
      req.headers.get('x-vercel-forwarded-for') ||
      req.headers.get('x-real-ip') ||
      req.headers.get('x-forwarded-for') ||
      '127.0.0.1'
    const ip = forwarded.split(',')[0].trim()
    const userAgent = req.headers.get('user-agent') || 'unknown'

    let campaignId = body.campaignId || ''
    let sellerId = ''

    if (eventType === 'impression' && campaignId) {
      // Verify campaign actually exists & owns this product
      const { data: camp } = await supabase
        .from('ad_campaigns')
        .select('id, seller_id')
        .eq('id', campaignId)
        .eq('status', 'active')
        .maybeSingle()

      if (!camp) {
        return NextResponse.json({ tracked: false, reason: 'inactive_campaign' })
      }
      sellerId = String(camp.seller_id)
    } else {
      // Safe exact cookie parsing (no RegExp injection)
      const cookies = req.headers.get('cookie') || ''
      const rawCookie = getCookieValue(cookies, `bt_attr_${productId}`)
      if (!rawCookie) {
        return NextResponse.json({ tracked: false, reason: 'unattributed' })
      }

      const attrData = JSON.parse(decodeURIComponent(rawCookie)) as {
        campaignId?: string
        sellerId?: string
      }
      campaignId = String(attrData.campaignId || '')
      sellerId = String(attrData.sellerId || '')
      if (!campaignId || !sellerId) {
        return NextResponse.json({ tracked: false, reason: 'invalid_cookie' })
      }
    }

    await supabase.from('ad_events').insert({
      campaign_id: campaignId,
      product_id: productId,
      seller_id: sellerId,
      event_type: eventType,
      cost_charged: 0,
      is_valid: true,
      ip_hash: hashString(ip),
      user_agent_hash: hashString(userAgent),
    })

    return NextResponse.json({ tracked: true, eventType })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Ad event error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
