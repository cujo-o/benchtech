import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getAdminDb } from '@/lib/supabase/admin'
import { Navbar } from '@/components/Navbar'
import { BuyerSidebar } from '@/components/storefront/BuyerSidebar'
import { PriceAlertsClient } from './PriceAlertsClient'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Price Alerts | BenchTech Abuja',
  description: 'Track target prices on live Abuja electronics and get notified when listings drop.',
}

export default async function PriceAlertsPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/login?next=/price-alerts')

  const adminDb = getAdminDb()

  const [{ data: alertRows }, { data: catalog }] = await Promise.all([
    adminDb
      .from('audit_events')
      .select('id, target_id, metadata, created_at')
      .eq('actor_id', user.id)
      .eq('action', 'buyer_price_alert')
      .eq('result', 'active')
      .order('created_at', { ascending: false })
      .limit(50),
    adminDb
      .from('products')
      .select('id, title, price, condition, brand, images, location')
      .eq('status', 'published')
      .order('created_at', { ascending: false })
      .limit(80),
  ])

  const catalogMap = new Map((catalog || []).map((p) => [p.id, p]))

  const alerts = (alertRows || []).map((row) => {
    const meta = (row.metadata || {}) as Record<string, unknown>
    const prodId = String(row.target_id || meta.product_id || '')
    const live = catalogMap.get(prodId)
    return {
      id: row.id,
      productId: prodId,
      productTitle: String(live?.title || meta.product_title || 'Hardware Item'),
      targetPrice: Number(meta.target_price || 0),
      initialPrice: Number(meta.initial_price || 0),
      currentPrice: live ? Number(live.price || 0) : null,
      image:
        live && Array.isArray(live.images) ? String(live.images[0] || '') : '',
      createdAt: row.created_at,
    }
  })

  const productOptions = (catalog || []).map((p) => ({
    id: p.id,
    title: p.title,
    price: Number(p.price || 0),
    condition: String(p.condition || 'used'),
  }))

  return (
    <div className="min-h-dvh bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      <Navbar />
      <div className="max-w-[1700px] w-full mx-auto flex flex-1">
        <BuyerSidebar />
        <main className="flex-1 min-w-0 p-3.5 sm:p-6 lg:p-8 max-w-5xl mx-auto">
          <PriceAlertsClient initialAlerts={alerts} products={productOptions} />
        </main>
      </div>
    </div>
  )
}
