import { createClient } from '@/lib/supabase/server'
import { getAdminDb, isAdminProfile } from '@/lib/supabase/admin'
import { getPlatformPolicyConfig } from '@/lib/platformSettings'
import { getSellerListingBillingSummary } from '@/lib/seller/listingBilling'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { Badge } from '@/components/ui/badge'
import { ManagePlanModal } from './ManagePlanModal'
import {
  Crown,
  TrendingUp,
  ArrowLeft,
  ShieldCheck,
  Gift,
  Settings,
} from 'lucide-react'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Merchant Subscriptions & Gifted Listings | BenchTech Admin',
}

export default async function AdminSubscriptionsPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/login?next=/admin/techpass')

  const adminDb = getAdminDb()
  const { data: viewerProfile } = await adminDb
    .from('profiles')
    .select('role, roles, is_admin')
    .eq('id', user.id)
    .maybeSingle()

  if (!isAdminProfile(viewerProfile as Record<string, unknown> | null)) {
    redirect('/feed')
  }

  const [{ data: sellers }, policy] = await Promise.all([
    adminDb
      .from('profiles')
      .select('*')
      .or('role.eq.seller,is_seller.eq.true,seller_plan.eq.pro,seller_plan.eq.pro_max,business_name.not.is.null')
      .order('created_at', { ascending: false })
      .limit(200),
    getPlatformPolicyConfig(),
  ])

  const sellerList = sellers || []
  const summaries = await Promise.all(
    sellerList.map((s) => getSellerListingBillingSummary(s.id))
  )

  const enrichedSellers = sellerList.map((s, idx) => ({
    ...s,
    billing: summaries[idx],
  }))

  const proMaxSellers = enrichedSellers.filter((s) => s.billing.tier === 'pro_max')
  const proSellers = enrichedSellers.filter((s) => s.billing.tier === 'pro')
  const freeSellers = enrichedSellers.filter((s) => s.billing.tier === 'free')

  const estimatedMRR = proSellers.length * 5000 + proMaxSellers.length * 12000

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto w-full text-slate-900 dark:text-slate-100">
      {/* 1. Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-3xl border border-slate-200/90 dark:border-slate-800 shadow-2xs">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/overview"
            className="p-2 rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-black tracking-tight">
                Merchant Plans &amp; Gifted Listings
              </h1>
              <Badge className="bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300 border border-purple-200 dark:border-purple-800 text-[10px] font-black uppercase">
                Pro &amp; Pro Max Hub
              </Badge>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Manage Free, Pro, and Pro Max tiers, gift complimentary extra listing credits, and monitor live MRR.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/admin/settings"
            className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 hover:opacity-90"
          >
            <Settings className="w-3.5 h-3.5" />
            <span>Extra Listing Fee: ₦{policy.extraListingFeeNaira.toLocaleString()}</span>
          </Link>
          <span className="text-xs font-bold px-3 py-1.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
            {sellerList.length} Merchants
          </span>
        </div>
      </div>

      {/* 2. Top Metric Cards Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Free Tier */}
        <div className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-200/90 dark:border-slate-800 shadow-2xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              Free Seller
            </span>
            <div className="w-7 h-7 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center font-black text-xs">
              {freeSellers.length}
            </div>
          </div>
          <p className="text-2xl font-black tracking-tight">
            ₦0 <span className="text-xs font-bold text-slate-400">/mo</span>
          </p>
          <p className="text-[11px] text-slate-400">
            {policy.standardCommissionRate}% commission • 5 gifted + ₦{policy.extraListingFeeNaira}/extra
          </p>
        </div>

        {/* Card 2: Seller Pro */}
        <div className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-blue-200/80 dark:border-blue-900/60 shadow-2xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black text-blue-700 dark:text-blue-400 uppercase tracking-wider flex items-center gap-1">
              <Crown className="w-3.5 h-3.5 fill-amber-400 text-amber-500" /> Seller Pro
            </span>
            <Badge className="bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300 text-[10px] font-bold">
              {proSellers.length} Active
            </Badge>
          </div>
          <p className="text-2xl font-black text-blue-600 dark:text-blue-400 tracking-tight">
            ₦5,000 <span className="text-xs font-bold text-slate-400">/mo</span>
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {policy.proCommissionRate}% fee • 25 gifted • ₦2,500 ad credit
          </p>
        </div>

        {/* Card 3: Seller Pro Max */}
        <div className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-purple-200/80 dark:border-purple-900/60 shadow-2xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black text-purple-700 dark:text-purple-400 uppercase tracking-wider flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" /> Seller Pro Max
            </span>
            <Badge className="bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300 text-[10px] font-bold">
              {proMaxSellers.length} Active
            </Badge>
          </div>
          <p className="text-2xl font-black text-purple-600 dark:text-purple-400 tracking-tight">
            ₦12,000 <span className="text-xs font-bold text-slate-400">/mo</span>
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            75 gifted • ₦5k credit • Teams &amp; Branches
          </p>
        </div>

        {/* Card 4: Subscription MRR */}
        <div className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-200/90 dark:border-slate-800 shadow-2xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              Subscription MRR
            </span>
            <div className="w-7 h-7 rounded-xl bg-emerald-50 dark:bg-emerald-950 text-emerald-600 flex items-center justify-center">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 tracking-tight">
            ₦{estimatedMRR.toLocaleString()}
          </p>
          <p className="text-[10px] text-slate-400">
            Recurring monthly Pro + Pro Max revenue
          </p>
        </div>
      </div>

      {/* 3. Enrolled Merchants Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div>
            <h3 className="font-black text-sm">Enrolled Merchant Directory</h3>
            <p className="text-xs text-slate-400">
              Switch plans or gift extra complimentary listings to any merchant.
            </p>
          </div>
          <span className="text-xs font-bold text-slate-500">
            {proMaxSellers.length} Pro Max • {proSellers.length} Pro • {freeSellers.length} Free
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[780px]">
            <thead>
              <tr className="border-b border-slate-100 dark:border-slate-800 text-slate-400 font-bold uppercase text-[10px]">
                <th className="pb-3">Store Details</th>
                <th className="pb-3">Contact</th>
                <th className="pb-3">Active Tier</th>
                <th className="pb-3">Gifted Listings</th>
                <th className="pb-3">Wallet Balance</th>
                <th className="pb-3">Commission</th>
                <th className="pb-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {enrichedSellers.length > 0 ? (
                enrichedSellers.map((seller) => {
                  const { billing } = seller
                  const sellerName =
                    seller.business_name || seller.full_name || 'Vendor Store'

                  return (
                    <tr key={seller.id} className="text-slate-700 dark:text-slate-300">
                      <td className="py-3.5 font-bold text-slate-900 dark:text-slate-100">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center font-bold text-xs shrink-0">
                            {sellerName[0]?.toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <span className="block truncate max-w-[160px]">{sellerName}</span>
                            <span className="text-[10px] text-slate-400 font-normal">
                              {seller.district || 'Abuja'} • {billing.activeListingsCount} live
                            </span>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5">
                        <span className="block text-slate-900 dark:text-slate-100">
                          {seller.email || 'No email'}
                        </span>
                        <span className="text-[10px] text-slate-400 font-mono">
                          {seller.phone || '—'}
                        </span>
                      </td>

                      <td className="py-3.5">
                        {billing.tier === 'pro_max' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                            <ShieldCheck className="w-2.5 h-2.5" /> Pro Max
                          </span>
                        ) : billing.tier === 'pro' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                            <Crown className="w-2.5 h-2.5 fill-amber-400 text-amber-500" /> Seller Pro
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                            Free Seller
                          </span>
                        )}
                      </td>

                      <td className="py-3.5">
                        <span className="font-bold text-slate-900 dark:text-white flex items-center gap-1">
                          <Gift className="w-3 h-3 text-emerald-500 shrink-0" />
                          {billing.remainingFreeCredits} / {billing.totalGiftedAndPackCredits} left
                        </span>
                        {billing.adminGiftedCredits > 0 && (
                          <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold block">
                            +{billing.adminGiftedCredits} admin gifted
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 font-bold text-slate-900 dark:text-slate-100">
                        ₦{billing.walletBalanceNaira.toLocaleString()}
                      </td>

                      <td className="py-3.5 font-black text-slate-900 dark:text-slate-100">
                        {billing.tier === 'free' ? (
                          <span>{policy.standardCommissionRate.toFixed(1)}%</span>
                        ) : (
                          <span className="text-emerald-600 dark:text-emerald-400">
                            {policy.proCommissionRate.toFixed(1)}%
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 text-right">
                        <ManagePlanModal
                          seller={{
                            id: seller.id,
                            business_name: seller.business_name,
                            full_name: seller.full_name,
                            email: seller.email,
                            tier: billing.tier,
                            remainingFreeCredits: billing.remainingFreeCredits,
                            totalGiftedAndPackCredits: billing.totalGiftedAndPackCredits,
                            adminGiftedCredits: billing.adminGiftedCredits,
                            walletBalanceNaira: billing.walletBalanceNaira,
                          }}
                        />
                      </td>
                    </tr>
                  )
                })
              ) : (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    No registered vendors found.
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
