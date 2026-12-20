import Link from 'next/link'
import { redirect } from 'next/navigation'
import {
  createClient,
  getRequestUser,
  getRequestProfile,
} from '@/lib/supabase/server'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Wallet, Calendar } from 'lucide-react'
import { computeSellerReputation } from '@/lib/reputation/engine'
import {
  PayoutDetailModal,
  PayoutStatementCsvButton,
} from './PayoutDetailModal'
import { getPayoutStatusMeta } from './payoutStatusMeta'

export const dynamic = 'force-dynamic'

export default async function SellerPayoutSchedulePage() {
  const [user, supabase] = await Promise.all([getRequestUser(), createClient()])

  if (!user) redirect('/login?next=/seller/payouts')

  const [profile, { data: orders }, sellerRep] = await Promise.all([
    getRequestProfile(),
    supabase
      .from('orders')
      .select('*')
      .eq('seller_id', user.id)
      .order('created_at', { ascending: false })
      .limit(200),
    computeSellerReputation(user.id),
  ])

  const allOrders = orders || []
  const availableBalance = Number(profile?.available_payout || 0)

  const disputedOrders = allOrders.filter(
    (o) =>
      o.dispute_status &&
      o.dispute_status !== 'none' &&
      o.dispute_status !== 'resolved' &&
      o.dispute_status !== 'closed' &&
      o.payout_status !== 'paid'
  )
  const disputedHoldTotal = disputedOrders.reduce(
    (acc, curr) => acc + Number(curr.seller_payout || 0),
    0
  )

  const heldInInspection = allOrders
    .filter(
      (o) =>
        o.payout_status === 'on_hold' &&
        (!o.dispute_status ||
          o.dispute_status === 'none' ||
          o.dispute_status === 'resolved' ||
          o.dispute_status === 'closed')
    )
    .reduce((acc, curr) => acc + Number(curr.seller_payout || 0), 0)

  const eligibleOrders = allOrders.filter((o) => o.payout_status === 'eligible')
  const nextPayoutTotal = eligibleOrders.reduce(
    (acc, curr) => acc + Number(curr.seller_payout || 0),
    0
  )

  return (
    <div className="space-y-6 w-full text-slate-900 dark:text-slate-100">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-black">Payout Schedule</h1>
            <Link href="/seller/reputation">
              <Badge
                className={`text-[10px] font-bold cursor-pointer ${
                  sellerRep.tier === 'T3'
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                    : sellerRep.tier === 'T2'
                    ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                }`}
              >
                {sellerRep.tierDef.fullLabel}
              </Badge>
            </Link>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {sellerRep.tierDef.settlementSummary} Inspect per-order proceeds, hold dates, dispute holds, and downloadable statements.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <PayoutStatementCsvButton orders={allOrders} />
          <Link href="/seller/wallet">
            <Button
              size="sm"
              variant="outline"
              className="text-xs font-bold rounded-xl h-10 border-slate-200 dark:border-slate-700 gap-1.5 cursor-pointer"
            >
              <Wallet className="w-4 h-4 text-blue-600" /> Wallet Overview
            </Button>
          </Link>
        </div>
      </div>

      {/* Summary Banner */}
      <div className="bg-slate-900 dark:bg-slate-900 text-white p-5 sm:p-6 rounded-3xl border border-slate-800 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5" /> Available / Next Transfer
          </span>
          <h2 className="text-2xl font-black tracking-tight">
            ₦{(nextPayoutTotal > 0 ? nextPayoutTotal : availableBalance).toLocaleString()}
          </h2>
          <p className="text-xs text-slate-400">
            {eligibleOrders.length} order{eligibleOrders.length === 1 ? '' : 's'} ready for transfer &bull; Available wallet balance: ₦{availableBalance.toLocaleString()}
          </p>
        </div>

        <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 text-xs space-y-1.5 w-full md:w-auto min-w-[240px]">
          <div className="flex justify-between gap-6 text-slate-300">
            <span>72h Inspection Hold:</span>
            <span className="font-bold text-white">₦{heldInInspection.toLocaleString()}</span>
          </div>
          {disputedHoldTotal > 0 && (
            <div className="flex justify-between gap-6 text-amber-300">
              <span>Disputed Order Hold ({disputedOrders.length}):</span>
              <span className="font-bold">₦{disputedHoldTotal.toLocaleString()}</span>
            </div>
          )}
          <div className="flex justify-between gap-6 text-slate-300">
            <span>Settlement Account:</span>
            <span className="font-bold text-white">{profile?.bank_name || 'Not Linked'}</span>
          </div>
        </div>
      </div>

      {disputedHoldTotal > 0 && (
        <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs text-amber-900 dark:text-amber-200">
          <strong>Dispute Isolation Notice:</strong> Only the disputed order amount (₦{disputedHoldTotal.toLocaleString()}) is held pending resolution. Your other undisputed orders continue settling normally on schedule.
        </div>
      )}

      {/* Orders Settlement Matrix */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100">
            Order Settlement Records
          </h3>
          <span className="text-[11px] text-slate-400">
            Click &ldquo;Details&rdquo; on any row to view fee deductions, expected release time, and hold reasons.
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs whitespace-nowrap">
            <thead>
              <tr className="border-b border-slate-100 dark:border-slate-800 text-slate-400 font-bold uppercase text-[10px]">
                <th className="pb-3 pr-4">Order</th>
                <th className="pb-3 px-4">Gross</th>
                <th className="pb-3 px-4">Net Payout</th>
                <th className="pb-3 px-4">Expected Release</th>
                <th className="pb-3 px-4">Status</th>
                <th className="pb-3 pl-4 text-right">Breakdown &amp; Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {allOrders.length > 0 ? (
                allOrders.map((o) => {
                  const statusMeta = getPayoutStatusMeta(o)
                  return (
                    <tr key={o.id} className="text-slate-700 dark:text-slate-300">
                      <td className="py-3.5 pr-4 font-bold text-slate-900 dark:text-slate-100 font-mono">
                        {o.order_number || o.id.slice(0, 8)}
                      </td>
                      <td className="py-3.5 px-4 font-semibold">
                        ₦{Number(o.total_amount || o.amount || 0).toLocaleString()}
                      </td>
                      <td className="py-3.5 px-4 font-black text-emerald-600 dark:text-emerald-400">
                        ₦{Number(o.seller_payout || 0).toLocaleString()}
                      </td>
                      <td className="py-3.5 px-4 text-slate-400">
                        {o.protection_ends_at
                          ? new Date(o.protection_ends_at).toLocaleDateString('en-NG')
                          : 'Pending delivery'}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${statusMeta.tone}`}
                        >
                          {statusMeta.label}
                        </span>
                      </td>
                      <td className="py-3.5 pl-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <PayoutDetailModal order={o} />
                        </div>
                      </td>
                    </tr>
                  )
                })
              ) : (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    No orders scheduled for settlement.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
