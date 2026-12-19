import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { ProGate } from '@/components/seller/ProGate'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { Calendar, Eye, TrendingUp, Lightbulb, Package } from 'lucide-react'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Seller Analytics & Insights | BenchTech Abuja',
}

export default async function SellerAnalyticsPage() {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/login?next=/seller/analytics')

  const [{ data: profile }, { data: products }, { data: orders }] =
    await Promise.all([
      supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
      supabase
        .from('products')
        .select('*')
        .eq('seller_id', user.id)
        .order('created_at', { ascending: false })
        .limit(200),
      supabase
        .from('orders')
        .select('*')
        .eq('seller_id', user.id)
        .neq('order_status', 'cancelled')
        .neq('order_status', 'refunded')
        .order('created_at', { ascending: true })
        .limit(200),
    ])

  const allProducts = products || []
  const allOrders = orders || []

  const activeProducts = allProducts.filter((p) => p.status === 'published')
  const soldProducts = allProducts.filter((p) => p.status === 'sold')
  const inactiveProducts = allProducts.filter(
    (p) =>
      p.status === 'hidden' ||
      p.status === 'draft' ||
      p.status === 'paused' ||
      p.status === 'unavailable'
  )

  const portfolioValue = activeProducts.reduce(
    (acc, curr) =>
      acc +
      (Number(curr.price) || 0) * Math.max(1, Number(curr.stock_quantity ?? 1)),
    0
  )
  const totalRevenue = allOrders.reduce(
    (acc, curr) => acc + (Number(curr.total_amount || curr.amount) || 0),
    0
  )
  const totalOrdersCount = allOrders.length
  const totalViews = allProducts.reduce(
    (acc, curr) => acc + (Number(curr.views_count ?? curr.views) || 0),
    0
  )
  const conversionRate =
    totalViews > 0
      ? ((totalOrdersCount / totalViews) * 100).toFixed(1)
      : '0.0'

  const categoryCounts: Record<string, number> = {}
  activeProducts.forEach((p) => {
    const cat = p.category || 'Other Hardware'
    categoryCounts[cat] = (categoryCounts[cat] || 0) + 1
  })

  const hasSales = allOrders.length > 0
  const recentOrders = allOrders.slice(-10)

  return (
    <ProGate
      profile={profile}
      featureTitle="Store Analytics & Intelligence"
      featureDescription="Gain real-time visibility into product view velocity, visitor conversion rates, and revenue trends across Abuja."
    >
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xs">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
                Store Analytics
              </h1>
              <Badge className="bg-purple-100 dark:bg-purple-950 text-purple-800 dark:text-purple-300 text-[10px] font-black uppercase">
                Pro Suite
              </Badge>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              Observed BenchTech platform activity — excludes cancelled/refunded orders and deduplicates rapid refreshes &amp; bots.
            </p>
          </div>

          <Badge
            variant="outline"
            className="text-xs font-bold gap-1.5 py-1.5 px-3 border-slate-200 dark:border-slate-700"
          >
            <Calendar className="w-3.5 h-3.5 text-slate-400" /> All-Time BenchTech Data (WAT)
          </Badge>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <Card className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs space-y-1">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              Active Inventory
            </span>
            <p className="text-2xl font-black text-slate-900 dark:text-white">
              {activeProducts.length}
            </p>
            <p className="text-[10px] text-slate-400">
              {allProducts.length} total registered listings
            </p>
          </Card>

          <Card className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs space-y-1">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              Portfolio Stock Value
            </span>
            <p className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
              ₦{portfolioValue.toLocaleString()}
            </p>
            <p className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">
              Live listed retail value
            </p>
          </Card>

          <Card className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs space-y-1">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              Verified Sales Value
            </span>
            <p className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
              ₦{totalRevenue.toLocaleString()}
            </p>
            <p className="text-[10px] text-slate-400">
              {totalOrdersCount} valid orders • {soldProducts.length} marked sold
            </p>
          </Card>

          <Card className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs space-y-1">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              Hidden / Draft
            </span>
            <p className="text-2xl font-black text-slate-900 dark:text-white">
              {inactiveProducts.length}
            </p>
            <p className="text-[10px] text-slate-400">Not visible in catalog</p>
          </Card>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <Card className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs space-y-1">
            <span className="text-xs text-slate-400 font-bold">Total Revenue</span>
            <p className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-1">
              ₦{totalRevenue.toLocaleString()}
            </p>
            <span className="text-[10px] font-bold text-slate-400">Active &amp; settled orders</span>
          </Card>

          <Card className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs space-y-1">
            <span className="text-xs text-slate-400 font-bold">Orders Received</span>
            <p className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-1">
              {totalOrdersCount}
            </p>
            <span className="text-[10px] font-bold text-slate-400">Verified purchases</span>
          </Card>

          <Card className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs space-y-1">
            <span className="text-xs text-slate-400 font-bold">Product Views</span>
            <p className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-1">
              {totalViews.toLocaleString()}
            </p>
            <span className="text-[10px] font-bold text-slate-400">Buyer catalog visits</span>
          </Card>

          <Card className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs space-y-1">
            <span className="text-xs text-slate-400 font-bold">Conversion Rate</span>
            <p className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-1">
              {conversionRate}%
            </p>
            <span className="text-[10px] font-bold text-slate-400">Orders per view</span>
          </Card>
        </div>

        {/* Touch-friendly Revenue Activity Chart (Always displays compact value labels for Android) */}
        <Card className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-2xs space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                Recent Order Revenue Activity
              </h3>
              <p className="text-xs text-slate-400">
                Latest {recentOrders.length} valid order values
              </p>
            </div>
            <span className="flex items-center gap-1.5 text-xs font-bold text-blue-600 dark:text-blue-400">
              <span className="w-2.5 h-2.5 rounded-full bg-blue-600" /> Revenue (₦)
            </span>
          </div>

          {hasSales ? (
            <div className="overflow-x-auto">
              <div className="h-60 min-w-[360px] flex items-end gap-2 pt-8 border-b border-slate-100 dark:border-slate-800 pb-2">
                {recentOrders.map((o, idx) => {
                  const amount = Number(o.total_amount || o.amount) || 0
                  const maxAmount = Math.max(
                    ...recentOrders.map(
                      (ro) => Number(ro.total_amount || ro.amount) || 1
                    )
                  )
                  const heightPct = Math.max(
                    Math.round((amount / maxAmount) * 100),
                    12
                  )

                  return (
                    <div
                      key={o.id || idx}
                      className="flex-1 flex flex-col items-center gap-1 h-full justify-end"
                    >
                      <span className="text-[9px] font-bold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        ₦{Math.round(amount / 1000)}k
                      </span>
                      <div
                        className="w-full max-w-[44px] bg-blue-600 hover:bg-blue-700 transition rounded-t-lg"
                        style={{ height: `${heightPct}%` }}
                      />
                      <span className="text-[9px] text-slate-400 truncate w-full text-center font-mono">
                        #{(o.order_number || o.id).slice(-4)}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>
          ) : (
            <div className="py-12 text-center bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-dashed border-slate-200 dark:border-slate-700 space-y-2">
              <TrendingUp className="w-6 h-6 text-slate-400 mx-auto" />
              <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200">
                No sales transactions recorded yet
              </h4>
            </div>
          )}
        </Card>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-2xs space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  Catalogue Performance
                </h3>
                <p className="text-xs text-slate-400">
                  Actual views and retail pricing
                </p>
              </div>
              <Link
                href="/seller/listings"
                className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline"
              >
                Manage Listings
              </Link>
            </div>

            {allProducts.length > 0 ? (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {allProducts.slice(0, 12).map((p) => (
                  <div
                    key={p.id}
                    className="py-3 flex items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {p.title}
                      </p>
                      <p className="text-[11px] text-slate-400 capitalize">
                        {p.category || 'Hardware'} •{' '}
                        {p.condition?.replace(/_/g, ' ') || 'Used'}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-xs font-black text-slate-900 dark:text-white">
                        ₦{Number(p.price).toLocaleString()}
                      </p>
                      <span className="text-[10px] font-bold text-blue-600 dark:text-blue-400 flex items-center justify-end gap-1">
                        <Eye className="w-3 h-3" />{' '}
                        {Number(p.views_count ?? p.views) || 0} views
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-12 text-center text-xs text-slate-400 space-y-2">
                <Package className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                <p>No technology listings published yet.</p>
              </div>
            )}
          </Card>

          <Card className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-2xs space-y-4">
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                Stock Category Breakdown
              </h3>
              <p className="text-xs text-slate-400">
                Distribution of your published inventory
              </p>
            </div>

            {Object.keys(categoryCounts).length > 0 ? (
              <div className="space-y-3.5 pt-1">
                {Object.entries(categoryCounts).map(([cat, count]) => {
                  const pct = Math.round(
                    (count / (activeProducts.length || 1)) * 100
                  )
                  return (
                    <div key={cat} className="space-y-1.5">
                      <div className="flex justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
                        <span className="capitalize">{cat}</span>
                        <span>
                          {count} items ({pct}%)
                        </span>
                      </div>
                      <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-2 overflow-hidden">
                        <div
                          className="bg-blue-600 h-full rounded-full"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            ) : (
              <div className="py-12 text-center text-xs text-slate-400">
                No published listings to analyze.
              </div>
            )}
          </Card>
        </div>

        <div className="bg-slate-900 text-white rounded-3xl p-5 shadow-xs flex items-start gap-4 border border-slate-800">
          <div className="w-10 h-10 rounded-2xl bg-white/10 flex items-center justify-center text-amber-400 shrink-0">
            <Lightbulb className="w-5 h-5" />
          </div>
          <div className="space-y-1 flex-1 text-xs">
            <h4 className="font-bold text-blue-300 uppercase tracking-wider">
              Store Performance Summary
            </h4>
            <p className="text-slate-200 leading-relaxed">
              {activeProducts.length === 0
                ? 'Your store is currently empty. Add verified listings to start tracking marketplace views and demand.'
                : totalOrdersCount === 0
                ? `You have ${activeProducts.length} active listing(s) valued at ₦${portfolioValue.toLocaleString()}. Open the Seller Intelligence Centre to check comparable prices and listing completeness.`
                : `You have ${totalOrdersCount} active/completed order(s) totaling ₦${totalRevenue.toLocaleString()}. Use the Intelligence Centre to monitor margins and buyer demand.`}
            </p>
          </div>
        </div>
      </div>
    </ProGate>
  )
}
