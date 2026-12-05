import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getAdminDb } from '@/lib/supabase/admin'
import { SellerReviewsClient, type SellerReviewRow } from './SellerReviewsClient'
import { Star } from 'lucide-react'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Buyer Reviews & Ratings | BenchTech Seller Hub',
}

export default async function SellerReviewsPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/login?next=/seller/reviews')

  const adminDb = getAdminDb()
  const [{ data: deliveredOrders }, { data: replyEvents }] = await Promise.all([
    adminDb
      .from('orders')
      .select(
        'id, order_number, created_at, delivered_at, delivery_status, order_status, product:products(title), buyer:profiles!orders_buyer_id_fkey(full_name)'
      )
      .eq('seller_id', user.id)
      .eq('delivery_status', 'verified')
      .order('delivered_at', { ascending: false })
      .limit(50),
    adminDb
      .from('audit_events')
      .select('target_id, action, metadata, created_at')
      .in('action', ['buyer_submitted_review', 'seller_review_reply'])
      .order('created_at', { ascending: false })
      .limit(200),
  ])

  const replyMap = new Map<string, string>()
  const reviewEventMap = new Map<
    string,
    { rating: number; comment: string; createdAt: string }
  >()

  for (const ev of replyEvents || []) {
    const m = (ev.metadata || {}) as Record<string, unknown>
    if (ev.action === 'seller_review_reply' && ev.target_id && !replyMap.has(ev.target_id)) {
      replyMap.set(ev.target_id, String(m.replyText || ''))
    } else if (
      ev.action === 'buyer_submitted_review' &&
      ev.target_id &&
      !reviewEventMap.has(ev.target_id)
    ) {
      reviewEventMap.set(ev.target_id, {
        rating: Math.max(1, Math.min(5, Number(m.rating || 5))),
        comment: String(m.comment || 'Verified delivery completed smoothly.'),
        createdAt: ev.created_at,
      })
    }
  }

  const reviews: SellerReviewRow[] = (deliveredOrders || [])
    .filter((o) => reviewEventMap.has(o.id))
    .map((o) => {
      const ev = reviewEventMap.get(o.id)!
      const prodObj = Array.isArray(o.product) ? o.product[0] : o.product
      const buyerObj = Array.isArray(o.buyer) ? o.buyer[0] : o.buyer
      return {
        id: o.id,
        orderNumber: o.order_number || o.id.slice(0, 8),
        productTitle: prodObj?.title || 'Hardware Device',
        buyerName: buyerObj?.full_name || 'Verified Buyer',
        rating: ev.rating,
        comment: ev.comment,
        createdAt: ev.createdAt,
        sellerReply: replyMap.get(o.id) || null,
      }
    })

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs">
        <div className="flex items-center gap-2">
          <Star className="w-5 h-5 text-amber-500 fill-amber-400" />
          <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900 dark:text-white">
            Verified Buyer Reviews &amp; Ratings
          </h1>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          View feedback from buyers with verified order deliveries and publish public merchant responses.
        </p>
      </div>

      <SellerReviewsClient reviews={reviews} />
    </div>
  )
}
