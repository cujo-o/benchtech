import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getPlatformPolicyConfig } from '@/lib/platformSettings'
import { ProGate } from '@/components/seller/ProGate'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { ReportsCsvExportButton } from './ReportsCsvExportButton'
import { ShoppingBag } from 'lucide-react'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Financial & Sales Reports | BenchTech Seller',
}

export default async function ReportsPage() {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/login?next=/seller/reports')

  const [{ data: profile }, { data: orders }, policy] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
    supabase
      .from('orders')
      .select(
        'id, order_number, total_amount, amount, marketplace_fee, seller_payout, order_status, status, delivery_method, fulfillment_type, created_at'
      )
      .eq('seller_id', user.id)
      .neq('order_status', 'cancelled')
      .neq('order_status', 'refunded')
      .order('created_at', { ascending: false })
      .limit(200),
    getPlatformPolicyConfig(),
  ])

  const isPro =
    profile?.seller_plan === 'pro' ||
    profile?.seller_plan === 'pro_max' ||
    profile?.subscription_tier === 'pro' ||
    profile?.subscription_tier === 'pro_max' ||
    profile?.subscription_plan === 'professional'

  const activeRatePercent = isPro
    ? policy.proCommissionRate
    : policy.standardCommissionRate
  const activeRateDecimal = activeRatePercent / 100

  const allOrders = (orders || []).map((o) => {
    const gross = Number(o.total_amount || o.amount || 0)
    const fee =
      o.marketplace_fee !== null && o.marketplace_fee !== undefined
        ? Number(o.marketplace_fee)
        : Math.round(gross * activeRateDecimal)
    const net =
      o.seller_payout !== null && o.seller_payout !== undefined
        ? Number(o.seller_payout)
        : Math.max(0, gross - fee)
    return {
      id: o.id,
      orderNumber: o.order_number || o.id.slice(0, 8),
      gross,
      commission: fee,
      netPayout: net,
      fulfillment: o.delivery_method || o.fulfillment_type || 'Delivery',
      status: o.order_status || o.status || 'paid',
      date: new Date(o.created_at).toLocaleDateString('en-NG'),
    }
  })

  const grossSales = allOrders.reduce((acc, curr) => acc + curr.gross, 0)
  const commissionPaid = allOrders.reduce((acc, curr) => acc + curr.commission, 0)
  const orderCount = allOrders.length
  const avgOrderValue = orderCount > 0 ? Math.round(grossSales / orderCount) : 0

  return (
    <ProGate
      profile={profile}
      featureTitle="Financial & Tax Reports"
      featureDescription="Generate exportable transaction summaries, commission fee breakdowns, and monthly earnings statements."
    >
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xs">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
                Business &amp; Sales Reports
              </h1>
              <Badge className="bg-purple-100 dark:bg-purple-950 text-purple-800 dark:text-purple-300 text-[10px] font-black uppercase">
                Pro Feature
              </Badge>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              Reconciled active sales (excluding cancelled/refunded orders) with CSV accounting export.
            </p>
          </div>

          <ReportsCsvExportButton rows={allOrders} />
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <Card className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              Gross Transaction Value
            </span>
            <p className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-1">
              ₦{grossSales.toLocaleString()}
            </p>
            <p className="text-[10px] text-slate-400">Active &amp; settled sales</p>
          </Card>

          <Card className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              Valid Orders
            </span>
            <p className="text-xl sm:text-2xl font-black text-blue-600 dark:text-blue-400 mt-1">
              {orderCount}
            </p>
            <p className="text-[10px] text-slate-400">Verified buyer checkouts</p>
          </Card>

          <Card className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              Average Order Value
            </span>
            <p className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-1">
              ₦{avgOrderValue.toLocaleString()}
            </p>
            <p className="text-[10px] text-slate-400">Per paying buyer</p>
          </Card>

          <Card className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              Marketplace Commission
            </span>
            <p className="text-xl sm:text-2xl font-black text-purple-600 dark:text-purple-400 mt-1">
              ₦{commissionPaid.toLocaleString()}
            </p>
            <p className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">
              {activeRatePercent}% {isPro ? 'Pro' : 'Standard'} Plan Rate
            </p>
          </Card>
        </div>

        <Card className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-2xs space-y-4">
          <h3 className="text-sm font-black text-slate-900 dark:text-white">
            Transaction &amp; Payout Ledger
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[580px]">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 text-slate-400 font-bold uppercase text-[10px] tracking-wider">
                  <th className="pb-3">Order Ref</th>
                  <th className="pb-3">Gross Total</th>
                  <th className="pb-3">Commission</th>
                  <th className="pb-3">Net Seller Payout</th>
                  <th className="pb-3">Fulfillment</th>
                  <th className="pb-3 text-right">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {allOrders.length > 0 ? (
                  allOrders.map((o) => (
                    <tr
                      key={o.id}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition"
                    >
                      <td className="py-3 font-mono font-bold text-slate-900 dark:text-white">
                        #{o.orderNumber}
                      </td>
                      <td className="py-3 font-black text-slate-900 dark:text-white">
                        ₦{o.gross.toLocaleString()}
                      </td>
                      <td className="py-3 text-purple-600 dark:text-purple-400 font-bold">
                        -₦{o.commission.toLocaleString()}
                      </td>
                      <td className="py-3 font-black text-emerald-600 dark:text-emerald-400">
                        ₦{o.netPayout.toLocaleString()}
                      </td>
                      <td className="py-3 capitalize text-slate-600 dark:text-slate-300">
                        {o.fulfillment}
                      </td>
                      <td className="py-3 text-right text-slate-400">{o.date}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-400 space-y-2">
                      <ShoppingBag className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                      <p className="font-semibold text-xs">No active orders recorded yet.</p>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </ProGate>
  )
}
