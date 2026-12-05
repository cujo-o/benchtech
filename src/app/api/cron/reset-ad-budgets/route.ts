import { NextResponse } from 'next/server'
import { getAdminDb } from '@/lib/supabase/admin'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  try {
    // Fail-closed CRON_SECRET verification
    const cronSecret = process.env.CRON_SECRET
    const authHeader = request.headers.get('authorization')
    if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json(
        { error: 'Unauthorized cron invocation' },
        { status: 401 }
      )
    }

    const supabase = getAdminDb()
    const nowIso = new Date().toISOString()

    // 1. Mark expired campaigns as 'completed'
    await supabase
      .from('ad_campaigns')
      .update({ status: 'completed', updated_at: nowIso })
      .lt('end_date', nowIso)
      .in('status', ['active', 'exhausted', 'paused'])

    // 2. Fetch active/exhausted Sponsored Search campaigns & batch-fetch seller wallets (no N+1!)
    const { data: searchCampaigns, error: fetchError } = await supabase
      .from('ad_campaigns')
      .select('id, seller_id, status, max_cpc')
      .eq('type', 'sponsored_search')
      .in('status', ['active', 'exhausted'])

    if (fetchError) throw fetchError

    const sellerIds = Array.from(
      new Set((searchCampaigns || []).map((c) => c.seller_id).filter(Boolean))
    )

    const walletMap = new Map<string, number>()
    if (sellerIds.length > 0) {
      const { data: wallets } = await supabase
        .from('ad_wallets')
        .select('seller_id, balance')
        .in('seller_id', sellerIds)

      for (const w of wallets || []) {
        walletMap.set(w.seller_id, Number(w.balance || 0))
      }
    }

    const toActivate: string[] = []
    const toExhaust: string[] = []
    let reactivatedCount = 0

    for (const campaign of searchCampaigns || []) {
      const balance = walletMap.get(campaign.seller_id) ?? 0
      const hasMinBalance = balance >= Number(campaign.max_cpc || 50)
      if (hasMinBalance) {
        toActivate.push(campaign.id)
        if (campaign.status === 'exhausted') reactivatedCount++
      } else {
        toExhaust.push(campaign.id)
      }
    }

    await Promise.all([
      toActivate.length > 0
        ? supabase
            .from('ad_campaigns')
            .update({ spent_today: 0, status: 'active', updated_at: nowIso })
            .in('id', toActivate)
        : Promise.resolve(),
      toExhaust.length > 0
        ? supabase
            .from('ad_campaigns')
            .update({ spent_today: 0, status: 'exhausted', updated_at: nowIso })
            .in('id', toExhaust)
        : Promise.resolve(),
    ])

    // 3. Payment+Delivery Spec §16: Advance verified orders whose buyer protection expired (with no dispute) to 'eligible'
    const { data: maturedOrders } = await supabase
      .from('orders')
      .select('id, seller_id')
      .eq('delivery_status', 'verified')
      .eq('payout_status', 'on_hold')
      .lt('protection_ends_at', nowIso)
      .or('dispute_status.is.null,dispute_status.eq.none')
      .limit(100)

    let maturedPayoutsCount = 0
    if (maturedOrders && maturedOrders.length > 0) {
      const maturedIds = maturedOrders.map((o) => o.id)
      await supabase
        .from('orders')
        .update({ payout_status: 'eligible', updated_at: nowIso })
        .in('id', maturedIds)

      await supabase.from('audit_events').insert(
        maturedOrders.map((o) => ({
          actor_id: o.seller_id,
          action: 'PROTECTION_EXPIRED',
          target_type: 'order',
          target_id: o.id,
          result: 'eligible',
          metadata: { transitioned_to: 'PAYOUT_ELIGIBLE' },
        }))
      )
      maturedPayoutsCount = maturedOrders.length
    }

    return NextResponse.json({
      success: true,
      processed: searchCampaigns?.length || 0,
      reactivated: reactivatedCount,
      keptExhaustedDueToZeroWallet: toExhaust.length,
      maturedPayoutsEligible: maturedPayoutsCount,
      timestamp: nowIso,
    })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Cron error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
