import { NextResponse } from 'next/server'
import crypto from 'crypto'
import { getAdminDb } from '@/lib/supabase/admin'

export const dynamic = 'force-dynamic'

function hashString(input: string) {
  return crypto.createHash('sha256').update(input).digest('hex')
}

export async function POST(req: Request) {
  try {
    const supabase = getAdminDb()
    const body = (await req.json().catch(() => ({}))) as {
      campaignId?: string
      productId?: string
    }
    const { campaignId, productId } = body

    if (!campaignId || !productId) {
      return NextResponse.json({ error: 'Missing parameters' }, { status: 400 })
    }

    // 1. Fetch Campaign, Link Verification, and Settings (never trust client-supplied sellerId!)
    const [{ data: campaign }, { data: linkRow }, { data: settings }] =
      await Promise.all([
        supabase
          .from('ad_campaigns')
          .select('id, seller_id, type, status, max_cpc, spent_today, daily_budget')
          .eq('id', campaignId)
          .maybeSingle(),
        supabase
          .from('ad_campaign_products')
          .select('product_id')
          .eq('campaign_id', campaignId)
          .eq('product_id', productId)
          .maybeSingle(),
        supabase
          .from('platform_settings')
          .select('cpc_suggested, attribution_window_days')
          .eq('id', 'global_config')
          .maybeSingle(),
      ])

    if (!campaign || campaign.status !== 'active' || !linkRow) {
      return NextResponse.json({ proceed: true, billed: false })
    }

    const sellerId = String(campaign.seller_id)

    // 2. Telemetry Capture (prefer platform-assigned IP header)
    const realIp =
      req.headers.get('x-vercel-forwarded-for') ||
      req.headers.get('x-real-ip') ||
      req.headers.get('x-forwarded-for') ||
      '127.0.0.1'
    const ip = realIp.split(',')[0].trim()
    const userAgent = req.headers.get('user-agent') || 'unknown'
    const ipHash = hashString(ip)
    const uaHash = hashString(userAgent)

    // 3. Fraud & Validity Filtering
    const isBot = /bot|spider|crawl|headless|curl|wget|python-requests/i.test(
      userAgent
    )
    const fifteenMinsAgo = new Date(Date.now() - 15 * 60 * 1000).toISOString()
    const { count: recentClicks } = await supabase
      .from('ad_events')
      .select('id', { count: 'exact', head: true })
      .eq('campaign_id', campaignId)
      .eq('ip_hash', ipHash)
      .eq('event_type', 'click')
      .gte('created_at', fifteenMinsAgo)

    let isValid = true
    let invalidReason: string | null = null

    if (isBot) {
      isValid = false
      invalidReason = 'bot_traffic'
    } else if ((recentClicks || 0) >= 3) {
      isValid = false
      invalidReason = 'click_flooding'
    }

    let costCharged = 0

    // 4. CPC Deduction (conditional update to prevent negative balance)
    if (campaign.type === 'sponsored_search' && isValid) {
      const actualCpc = Math.max(
        10,
        Math.min(Number(campaign.max_cpc || 100), Number(settings?.cpc_suggested || 100))
      )

      const { data: wallet } = await supabase
        .from('ad_wallets')
        .select('balance, total_spent')
        .eq('seller_id', sellerId)
        .maybeSingle()

      if (wallet && Number(wallet.balance || 0) >= actualCpc) {
        const nextBalance = Math.max(0, Number(wallet.balance) - actualCpc)
        const { data: deducted } = await supabase
          .from('ad_wallets')
          .update({
            balance: nextBalance,
            total_spent: Number(wallet.total_spent || 0) + actualCpc,
          })
          .eq('seller_id', sellerId)
          .gte('balance', actualCpc)
          .select('balance')
          .maybeSingle()

        if (deducted) {
          costCharged = actualCpc
          const newSpentToday = Number(campaign.spent_today || 0) + actualCpc
          const isExhausted =
            newSpentToday >= Number(campaign.daily_budget || 0) ||
            nextBalance < actualCpc

          await supabase
            .from('ad_campaigns')
            .update({
              spent_today: newSpentToday,
              status: isExhausted ? 'exhausted' : 'active',
            })
            .eq('id', campaignId)
        } else {
          isValid = false
          invalidReason = 'insufficient_wallet_balance'
        }
      } else {
        isValid = false
        invalidReason = 'insufficient_wallet_balance'
      }
    }

    // 5. Log Ad Event
    const { data: adEvent } = await supabase
      .from('ad_events')
      .insert({
        campaign_id: campaignId,
        product_id: productId,
        seller_id: sellerId,
        event_type: 'click',
        cost_charged: costCharged,
        is_valid: isValid,
        invalid_reason: invalidReason,
        ip_hash: ipHash,
        user_agent_hash: uaHash,
      })
      .select('id')
      .single()

    // 6. Set Attribution Cookie
    const attrPayload = JSON.stringify({
      campaignId,
      productId,
      sellerId,
      adEventId: adEvent?.id,
      timestamp: Date.now(),
    })

    const response = NextResponse.json({ success: true, isValid, costCharged })
    const days = Number(settings?.attribution_window_days || 7)
    response.cookies.set(`bt_attr_${productId}`, attrPayload, {
      maxAge: days * 24 * 60 * 60,
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
    })

    return response
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Click tracking error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
