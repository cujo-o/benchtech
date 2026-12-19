import { createClient } from '@/lib/supabase/server'
import { getAdminDb } from '@/lib/supabase/admin'
import { settlePaystackTransaction } from '@/lib/payments/settlePaystackTransaction'
import { getSellerListingBillingSummary } from '@/lib/seller/listingBilling'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { Badge } from '@/components/ui/badge'
import { HelpTooltip, HowItWorksCorner } from '@/components/ui/HelpTooltip'
import { AddFundsModal } from '@/components/ads/AddFundsModal'
import { BuyListingPackModal } from '@/components/seller/BuyListingPackModal'
import { WithdrawModal } from './WithdrawModal'
import {
  Wallet,
  Clock,
  Megaphone,
  CreditCard,
  ShieldCheck,
  CheckCircle2,
  TrendingUp,
  Gift,
} from 'lucide-react'

export const dynamic = 'force-dynamic'

export default async function SellerWalletPage({
  searchParams,
}: {
  searchParams: Promise<{ reference?: string; trxref?: string; wallet_topup?: string }>
}) {
  const params = await searchParams
  const reference = (params?.reference || params?.trxref || '').trim()

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  const supabaseAdmin = getAdminDb()
  let newlyCreditedAmount: number | null = null
  let newlyCreditedPackCount: number | null = null

  if (reference) {
    const secretKey = process.env.PAYSTACK_SECRET_KEY
    if (secretKey) {
      try {
        const paystackRes = await fetch(
          `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
          {
            headers: { Authorization: `Bearer ${secretKey}` },
            cache: 'no-store',
          }
        )
        const paystackData = await paystackRes.json()

        if (paystackData.status && paystackData.data?.status === 'success') {
          const txData = paystackData.data
          const txMeta = (txData.metadata || {}) as Record<string, unknown>

          if (
            (txMeta.purpose === 'ad_wallet_topup' ||
              txMeta.purpose === 'listing_credit_pack') &&
            String(txMeta.seller_id || '') === user.id
          ) {
            const settled = await settlePaystackTransaction(txData, user.id)
            if (settled.verified && !settled.alreadyProcessed && settled.creditedAmount) {
              if (txMeta.purpose === 'listing_credit_pack') {
                newlyCreditedPackCount = settled.creditedAmount
              } else {
                newlyCreditedAmount = settled.creditedAmount
              }
            }
          }
        }
      } catch (err) {
        console.error('Paystack verification error on wallet page:', err)
      }
    }
  }

  const [
    { data: profile },
    { data: adWallet },
    { data: orders },
    { data: withdrawalEvents },
    listingBilling,
  ] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
    supabase.from('ad_wallets').select('*').eq('seller_id', user.id).maybeSingle(),
    supabase
      .from('orders')
      .select('*')
      .eq('seller_id', user.id)
      .order('created_at', { ascending: false }),
    supabaseAdmin
      .from('audit_events')
      .select('*')
      .eq('actor_id', user.id)
      .eq('action', 'seller_requested_bank_withdrawal')
      .order('created_at', { ascending: false })
      .limit(20),
    getSellerListingBillingSummary(user.id),
  ])

  const availablePayout = Number(profile?.available_payout || 0)
  const adWalletBalance = Number(adWallet?.balance || 0).toLocaleString()

  const pendingVerification = (orders || [])
    .filter((o) => {
      const st = o.order_status || o.status
      return (
        st !== 'cancelled' &&
        st !== 'refunded' &&
        o.payout_status !== 'paid' &&
        (st === 'paid' ||
          st === 'in_escrow' ||
          st === 'dispatched' ||
          st === 'delivered' ||
          o.payout_status === 'on_hold' ||
          o.payout_status === 'eligible')
      )
    })
    .reduce((acc, curr) => acc + Number(curr.seller_payout || 0), 0)

  const totalSettledEarnings = (orders || [])
    .filter(
      (o) =>
        o.order_status === 'completed' ||
        o.status === 'completed' ||
        o.payout_status === 'paid'
    )
    .reduce((acc, curr) => acc + Number(curr.seller_payout || 0), 0)

  const bankInfo = {
    bank_name: profile?.bank_name,
    account_number: profile?.account_number,
    account_name: profile?.account_name,
  }

  return (
    <div className="space-y-6 w-full text-slate-900 dark:text-slate-100">
      {(newlyCreditedAmount !== null || newlyCreditedPackCount !== null) && (
        <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-2xl p-4 flex items-center justify-between text-emerald-800 dark:text-emerald-200 animate-in fade-in">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <div>
              <p className="text-xs font-bold">
                {newlyCreditedPackCount !== null
                  ? 'Listing Credits Added Successfully'
                  : 'Wallet Credited Successfully'}
              </p>
              <p className="text-[11px] text-emerald-700 dark:text-emerald-300">
                {newlyCreditedPackCount !== null
                  ? `${newlyCreditedPackCount} prepaid listing credits have been added to your account.`
                  : `₦${Number(newlyCreditedAmount || 0).toLocaleString()} has been added to your Ad & Listing Wallet balance.`}
              </p>
            </div>
          </div>
          <Link
            href="/seller/wallet"
            className="text-xs font-bold underline text-emerald-700 dark:text-emerald-400"
          >
            Dismiss
          </Link>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2.5 tracking-tight">
            <div className="p-2 rounded-2xl bg-blue-600 text-white shadow-xs">
              <Wallet className="w-5 h-5" />
            </div>
            Financial Balance &amp; Payouts
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Track sales revenue, available balances, and marketing budgets.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <HowItWorksCorner
            title="How Wallets & Bank Payouts Work"
            steps={[
              {
                heading: '1. Buyer Payment & Protection Hold',
                body: 'When a buyer pays for your item, the net payout (after the 5% Pro or 7% Standard commission) is held safely in Pending Delivery Verification.',
              },
              {
                heading: '2. Handover OTP & Inspection Window',
                body: 'Once the courier verifies the buyer’s 6-digit handover OTP and the inspection period completes (or you use Early Payout), funds move to Available for Withdrawal.',
              },
              {
                heading: '3. Direct Nigerian Bank Withdrawal',
                body: 'Click Withdraw Funds, select your bank from the verified list, and enter any amount from ₦2,000 upward. Transfers settle to your bank within 24 hours.',
              },
              {
                heading: '4. Promotion Wallet',
                body: 'Your Promotion Wallet is a separate prepaid balance used strictly for Sponsored Search click campaigns.',
              },
            ]}
          />
          <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />{' '}
            Payment Protection Active
          </span>
        </div>
      </div>

      {/* Balance Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Sales Settlement Card */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs flex flex-col justify-between space-y-6">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                <CreditCard className="w-4 h-4" /> Sales Settlement Balance
              </span>
              <Badge className="bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[10px] font-bold">
                Direct Bank Transfer
              </Badge>
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider flex items-center">
                <span>Available for Withdrawal</span>
                <HelpTooltip text="Cleared net earnings ready to be withdrawn directly to your linked Nigerian bank account (minimum ₦2,000)." />
              </p>
              <p className="text-3xl sm:text-4xl font-black text-slate-900 dark:text-white tracking-tight mt-1">
                ₦{availablePayout.toLocaleString()}
              </p>
            </div>
            <div className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-100 dark:border-slate-800 space-y-2 text-xs">
              <div className="flex justify-between items-center text-slate-600 dark:text-slate-300">
                <span className="flex items-center gap-1.5 font-medium">
                  <Clock className="w-3.5 h-3.5 text-amber-500" />
                  <span>Pending Delivery Verification:</span>
                  <HelpTooltip text="Net earnings from paid orders currently in delivery or within the 72-hour buyer inspection window." />
                </span>
                <span className="font-bold text-slate-900 dark:text-slate-100">
                  ₦{pendingVerification.toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between items-center text-slate-600 dark:text-slate-300 border-t border-slate-100 dark:border-slate-700/60 pt-2">
                <span className="flex items-center gap-1.5 font-medium">
                  <TrendingUp className="w-3.5 h-3.5 text-blue-500" />
                  <span>Completed Settlements:</span>
                  <HelpTooltip text="Cumulative net revenue from all orders that have completed buyer inspection." />
                </span>
                <span className="font-bold text-slate-900 dark:text-slate-100">
                  ₦{totalSettledEarnings.toLocaleString()}
                </span>
              </div>
            </div>
          </div>
          <div>
            <WithdrawModal
              availableBalance={availablePayout}
              initialBank={bankInfo}
            />
          </div>
        </div>

        {/* Ad & Listing Wallet Card */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs flex flex-col justify-between space-y-6">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase tracking-wider text-blue-600 dark:text-blue-400 flex items-center gap-1.5">
                <Megaphone className="w-4 h-4" /> Ad &amp; Listing Wallet
              </span>
              <Badge className="bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300 border border-blue-200 dark:border-blue-800 text-[10px] font-bold">
                Listings &amp; Search Ads
              </Badge>
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider flex items-center">
                <span>Current Wallet Balance</span>
                <HelpTooltip text={`Used automatically for extra product listings (₦${listingBilling.extraListingFeeNaira.toLocaleString()}/listing beyond gifted credits) and Sponsored Search clicks.`} />
              </p>
              <p className="text-3xl sm:text-4xl font-black text-slate-900 dark:text-white tracking-tight mt-1">
                ₦{adWalletBalance}
              </p>
            </div>
            <div className="p-4 bg-blue-50/50 dark:bg-blue-950/30 rounded-2xl border border-blue-100 dark:border-blue-900/50 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-blue-950 dark:text-blue-200 flex items-center gap-1.5">
                  <Gift className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  Gifted &amp; Pack Listing Credits
                </span>
                <span className="font-black text-emerald-600 dark:text-emerald-400">
                  {listingBilling.remainingFreeCredits} remaining
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                {listingBilling.tierName} includes {listingBilling.tierGiftedCredits} gifted listings
                {listingBilling.adminGiftedCredits > 0 ? ` + ${listingBilling.adminGiftedCredits} gifted by Admin` : ''}
                {listingBilling.purchasedPackCredits > 0 ? ` + ${listingBilling.purchasedPackCredits} purchased` : ''}.
                Publish unlimited extra listings at ₦{listingBilling.extraListingFeeNaira.toLocaleString()} each from this balance.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <AddFundsModal currentBalance={adWalletBalance} />
            <BuyListingPackModal
              unitFeeNaira={listingBilling.extraListingFeeNaira}
              userEmail={user.email || ''}
              buttonLabel="Buy Listing Pack"
            />
          </div>
        </div>
      </div>

      {/* Payment Release Notice */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-xs">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5 text-blue-600 dark:text-blue-400" />
          </div>
          <div>
            <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100">
              Payment Settlement Policy
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Net proceeds are made available after delivery verification and the standard buyer inspection window.
            </p>
          </div>
        </div>
        {bankInfo.account_number ? (
          <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs shrink-0">
            <span className="text-slate-400 block text-[10px] uppercase font-bold">
              Settlement Account
            </span>
            <span className="font-bold text-slate-900 dark:text-slate-100">
              {bankInfo.bank_name} • {bankInfo.account_number}
            </span>
          </div>
        ) : (
          <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 text-xs py-1.5 px-3 rounded-xl shrink-0">
            No Bank Account Linked
          </Badge>
        )}
      </div>

      {/* Ledger Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 space-y-4 shadow-xs">
        <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
          <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100">
            Settlement &amp; Order History
          </h3>
          <p className="text-xs text-slate-400">
            Record of completed orders and processed bank disbursements.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs whitespace-nowrap">
            <thead>
              <tr className="border-b border-slate-100 dark:border-slate-800 text-slate-400 font-bold uppercase text-[10px]">
                <th className="pb-3 pr-4">Reference</th>
                <th className="pb-3 px-4">Type</th>
                <th className="pb-3 px-4">Gross Total</th>
                <th className="pb-3 px-4">Platform Fee</th>
                <th className="pb-3 px-4">Net Amount</th>
                <th className="pb-3 px-4">Status</th>
                <th className="pb-3 pl-4 text-right">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {/* Recent Bank Withdrawal Requests */}
              {(withdrawalEvents || []).map((w: any) => {
                const amt = Number(w.metadata?.amount || 0)
                const ref = w.metadata?.reference || w.id.slice(0, 8)
                const bankLabel = w.metadata?.bank_name || 'Bank Transfer'
                return (
                  <tr
                    key={w.id}
                    className="text-slate-700 dark:text-slate-300 bg-emerald-50/20 dark:bg-emerald-950/10"
                  >
                    <td className="py-3.5 pr-4 font-bold text-slate-900 dark:text-slate-100 font-mono">
                      {ref}
                    </td>
                    <td className="py-3.5 px-4 font-bold text-blue-600 dark:text-blue-400">
                      Bank Withdrawal ({bankLabel})
                    </td>
                    <td className="py-3.5 px-4 font-semibold">
                      ₦{amt.toLocaleString()}
                    </td>
                    <td className="py-3.5 px-4 text-slate-400 font-medium">
                      ₦0
                    </td>
                    <td className="py-3.5 px-4 font-black text-emerald-600 dark:text-emerald-400">
                      -₦{amt.toLocaleString()}
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                        {w.result === 'paid' ? 'Settled' : 'Processing Payout'}
                      </span>
                    </td>
                    <td className="py-3.5 pl-4 text-right text-slate-400">
                      {new Date(w.created_at).toLocaleDateString('en-NG')}
                    </td>
                  </tr>
                )
              })}

              {/* Product Sales Rows */}
              {orders && orders.length > 0 ? (
                orders.map((o) => {
                  const gross = Number(o.amount || o.seller_payout || 0)
                  const comm = Number(o.marketplace_fee || 0)
                  const adFee = Number(o.ad_fee || 0)
                  const net = Number(o.seller_payout || gross - comm - adFee)

                  return (
                    <tr
                      key={o.id}
                      className="text-slate-700 dark:text-slate-300"
                    >
                      <td className="py-3.5 pr-4 font-bold text-slate-900 dark:text-slate-100 font-mono">
                        {o.payment_reference || o.order_number || o.id.slice(0, 8)}
                      </td>
                      <td className="py-3.5 px-4">Product Sale</td>
                      <td className="py-3.5 px-4 font-semibold">
                        ₦{gross.toLocaleString()}
                      </td>
                      <td className="py-3.5 px-4 text-slate-400 font-medium">
                        -₦{(comm + adFee).toLocaleString()}
                      </td>
                      <td className="py-3.5 px-4 font-black text-emerald-600 dark:text-emerald-400">
                        ₦{net.toLocaleString()}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            o.status === 'completed' || o.payout_status === 'paid'
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                              : 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                          }`}
                        >
                          {o.status === 'completed' || o.payout_status === 'paid'
                            ? 'Settled'
                            : 'Inspection Hold'}
                        </span>
                      </td>
                      <td className="py-3.5 pl-4 text-right text-slate-400">
                        {new Date(o.created_at).toLocaleDateString('en-NG')}
                      </td>
                    </tr>
                  )
                })
              ) : (withdrawalEvents || []).length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    No order transactions recorded.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}