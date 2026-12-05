import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getAdminDb } from '@/lib/supabase/admin'
import type { ScheduledPromotion } from '@/app/seller/proActions'
import { PromotionSchedulerClient } from './PromotionSchedulerClient'
import { CalendarClock, ArrowLeft } from 'lucide-react'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Advanced Promotion Scheduler | BenchTech Seller Pro',
}

export default async function SellerPromotionSchedulerPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/login?next=/seller/promotions/scheduler')

  const adminDb = getAdminDb()
  const [{ data: promoEvents }, { data: products }] = await Promise.all([
    adminDb
      .from('audit_events')
      .select('id, result, metadata, created_at')
      .eq('actor_id', user.id)
      .eq('action', 'seller_scheduled_promotion')
      .order('created_at', { ascending: false })
      .limit(100),
    adminDb
      .from('products')
      .select('id, title, price')
      .eq('seller_id', user.id)
      .eq('status', 'published')
      .order('created_at', { ascending: false })
      .limit(100),
  ])

  const nowMs = Date.now()
  const promotions: ScheduledPromotion[] = (promoEvents || []).map((ev) => {
    const m = (ev.metadata || {}) as Record<string, unknown>
    const startAt = String(m.start_at || ev.created_at)
    const endAt = String(m.end_at || ev.created_at)
    const startMs = new Date(startAt).getTime()
    const endMs = new Date(endAt).getTime()

    let computedStatus: ScheduledPromotion['status'] = 'scheduled'
    if (ev.result === 'cancelled') computedStatus = 'cancelled'
    else if (endMs <= nowMs) computedStatus = 'completed'
    else if (startMs <= nowMs && endMs > nowMs) computedStatus = 'active'

    return {
      id: ev.id,
      title: String(m.title || 'Campaign'),
      type: (m.type as ScheduledPromotion['type']) || 'limited_time',
      promoCode: m.promo_code ? String(m.promo_code) : null,
      discountType: m.discount_type === 'fixed' ? 'fixed' : 'percentage',
      discountValue: Number(m.discount_value || 0),
      bundlePrice: m.bundle_price ? Number(m.bundle_price) : null,
      productIds: Array.isArray(m.product_ids) ? m.product_ids.map(String) : [],
      startAt,
      endAt,
      maxUses: m.max_uses ? Number(m.max_uses) : null,
      minOrderAmount: m.min_order_amount ? Number(m.min_order_amount) : 0,
      status: computedStatus,
      createdAt: ev.created_at,
    }
  })

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <CalendarClock className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900 dark:text-white">
              Advanced Promotion Scheduler
            </h1>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Plan limited-time offers, product bundles, checkout-ready promo codes, and seasonal campaigns with automatic start/expiry and conflict checks.
          </p>
        </div>

        <Link
          href="/seller/promotions"
          className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Promotions &amp; Ads Hub
        </Link>
      </div>

      <PromotionSchedulerClient
        promotions={promotions}
        products={(products || []).map((p) => ({
          id: p.id,
          title: p.title,
          price: Number(p.price || 0),
        }))}
      />
    </div>
  )
}
