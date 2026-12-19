import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getAdminDb } from '@/lib/supabase/admin'
import { Navbar } from '@/components/Navbar'
import { BuyerSidebar } from '@/components/storefront/BuyerSidebar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Wallet,
  RotateCcw,
  ShieldCheck,
  Ticket,
  ArrowRight,
  Clock,
  Tag,
} from 'lucide-react'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'My Wallet & Vouchers | BenchTech Abuja',
  description: 'Track your buyer-protected orders, refund status, and active promo vouchers.',
}

export default async function BuyerWalletPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/login?next=/wallet')

  const adminDb = getAdminDb()

  const [{ data: orders }, { data: refunds }, { data: spinWins }, { data: redeemedEvents }] =
    await Promise.all([
      adminDb
        .from('orders')
        .select('id, order_number, amount, total_amount, order_status, delivery_status, payout_status, created_at')
        .eq('buyer_id', user.id)
        .order('created_at', { ascending: false })
        .limit(50),
      adminDb
        .from('refunds')
        .select('id, order_id, amount, status, reason, created_at')
        .eq('buyer_id', user.id)
        .order('created_at', { ascending: false })
        .limit(30),
      adminDb
        .from('audit_events')
        .select('id, metadata, created_at')
        .eq('actor_id', user.id)
        .eq('action', 'techspin_reward_won')
        .order('created_at', { ascending: false })
        .limit(20),
      adminDb
        .from('audit_events')
        .select('target_id')
        .eq('actor_id', user.id)
        .eq('action', 'promo_code_redeemed'),
    ])

  const redeemedCodes = new Set(
    (redeemedEvents || []).map((e) => String(e.target_id || '').toUpperCase())
  )

  const now = new Date()
  const vouchers = (spinWins || [])
    .map((ev) => {
      const m = (ev.metadata || {}) as Record<string, unknown>
      const code = String(m.code || '').toUpperCase()
      const expiresAt = m.expires_at ? new Date(String(m.expires_at)) : null
      const isExpired = Boolean(expiresAt && now > expiresAt)
      const isRedeemed = redeemedCodes.has(code)
      return {
        id: ev.id,
        code,
        label: String(m.label || 'Reward Voucher'),
        value: Number(m.value || 0),
        prizeType: String(m.prize_type || 'discount'),
        expiresAt: expiresAt ? expiresAt.toISOString() : null,
        isExpired,
        isRedeemed,
      }
    })
    .filter((v) => Boolean(v.code))

  const activeVouchers = vouchers.filter((v) => !v.isExpired && !v.isRedeemed)

  const protectedEscrowTotal = (orders || [])
    .filter(
      (o) =>
        o.order_status !== 'cancelled' &&
        o.order_status !== 'refunded' &&
        o.payout_status === 'on_hold'
    )
    .reduce((sum, o) => sum + Number(o.total_amount || o.amount || 0), 0)

  const totalRefunded = (refunds || [])
    .filter((r) => r.status === 'completed' || r.status === 'approved')
    .reduce((sum, r) => sum + Number(r.amount || 0), 0)

  return (
    <div className="min-h-dvh bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      <Navbar />
      <div className="max-w-[1700px] w-full mx-auto flex flex-1">
        <BuyerSidebar />

        <main className="flex-1 min-w-0 p-3.5 sm:p-6 lg:p-8 max-w-5xl mx-auto space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-blue-600 text-white flex items-center justify-center shrink-0">
                <Wallet className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
                  My Wallet, Protected Orders &amp; Vouchers
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  View active buyer-protection order holds, refund tracking, and redeemable vouchers.
                </p>
              </div>
            </div>

            <Link href="/deals">
              <Button className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl h-10 px-4 gap-1.5 cursor-pointer">
                <Tag className="w-4 h-4" />
                <span>Deals &amp; Offers</span>
              </Button>
            </Link>
          </div>

          {/* KPI Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-xs space-y-1">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                In Buyer Protection
              </span>
              <p className="text-2xl font-black text-slate-900 dark:text-white">
                ₦{protectedEscrowTotal.toLocaleString()}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Protected until delivery handover &amp; inspection completes
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-xs space-y-1">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Ticket className="w-3.5 h-3.5 text-blue-500" />
                Active Vouchers
              </span>
              <p className="text-2xl font-black text-blue-600 dark:text-blue-400">
                {activeVouchers.length}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Apply codes directly inside Checkout
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-xs space-y-1">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <RotateCcw className="w-3.5 h-3.5 text-amber-500" />
                Approved Refunds
              </span>
              <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
                ₦{totalRefunded.toLocaleString()}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Reversed to your original payment method
              </p>
            </div>
          </div>

          {/* Redeemable Vouchers */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h2 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Ticket className="w-4 h-4 text-blue-600" />
                <span>My Reward Vouchers</span>
              </h2>
              <Link
                href="/checkout"
                className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1"
              >
                <span>Use at Checkout</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {vouchers.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                No vouchers yet. Browse Deals &amp; Offers for seller promo codes you can apply at checkout.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {vouchers.map((v) => (
                  <div
                    key={v.id}
                    className={`p-4 rounded-2xl border flex items-center justify-between gap-3 ${
                      v.isExpired || v.isRedeemed
                        ? 'bg-slate-50 dark:bg-slate-800/30 border-slate-200 dark:border-slate-800 opacity-60'
                        : 'bg-blue-50/50 dark:bg-blue-950/30 border-blue-200 dark:border-blue-800'
                    }`}
                  >
                    <div className="space-y-1 min-w-0">
                      <p className="text-xs font-black text-slate-900 dark:text-white truncate">
                        {v.label}
                      </p>
                      <p className="font-mono text-sm font-black text-blue-600 dark:text-blue-400">
                        {v.code}
                      </p>
                      {v.expiresAt && (
                        <p className="text-[11px] text-slate-500 flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          Expires {new Date(v.expiresAt).toLocaleDateString('en-NG')}
                        </p>
                      )}
                    </div>
                    <Badge
                      className={
                        v.isRedeemed
                          ? 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px]'
                          : v.isExpired
                          ? 'bg-red-50 text-red-700 text-[10px]'
                          : 'bg-emerald-600 text-white text-[10px]'
                      }
                    >
                      {v.isRedeemed ? 'Used' : v.isExpired ? 'Expired' : 'Active'}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Refund History */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4">
            <h2 className="text-sm font-black text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-3">
              Refund &amp; Cancellation History
            </h2>

            {!refunds || refunds.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                No refunds recorded on your account.
              </p>
            ) : (
              <div className="space-y-2.5">
                {refunds.map((r) => (
                  <Link
                    key={r.id}
                    href={`/refunds/${r.id}`}
                    className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 hover:border-blue-500 flex flex-wrap items-center justify-between gap-3 transition text-xs"
                  >
                    <div>
                      <p className="font-bold text-slate-900 dark:text-white">
                        ₦{Number(r.amount || 0).toLocaleString()} Refund
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {r.reason || 'Order refund'} •{' '}
                        {new Date(r.created_at).toLocaleDateString('en-NG')}
                      </p>
                    </div>
                    <Badge className="capitalize text-[10px] font-bold">
                      {r.status}
                    </Badge>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  )
}
