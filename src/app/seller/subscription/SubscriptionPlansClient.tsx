'use client'

import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { BuyListingPackModal } from '@/components/seller/BuyListingPackModal'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import {
  Check,
  Minus,
  Crown,
  ArrowRight,
  Loader2,
  AlertCircle,
  CheckCircle2,
  ShieldCheck,
  Gift,
  Wallet,
} from 'lucide-react'

type PlanTier = 'free' | 'pro' | 'pro_max'

interface SubscriptionPlansClientProps {
  extraListingFeeNaira: number
  standardCommissionRate: number
  proCommissionRate: number
  initialCurrentPlan: PlanTier
  remainingGiftedCredits: number
  totalGiftedCredits: number
  walletBalanceNaira: number
  userEmail: string
  userId: string
}

export function SubscriptionPlansClient({
  extraListingFeeNaira,
  standardCommissionRate,
  proCommissionRate,
  initialCurrentPlan,
  remainingGiftedCredits,
  totalGiftedCredits,
  walletBalanceNaira,
  userEmail,
  userId,
}: SubscriptionPlansClientProps) {
  const router = useRouter()
  const supabase = createClient()

  const [currentPlan, setCurrentPlan] = useState<PlanTier>(initialCurrentPlan)
  const [selectedPlan, setSelectedPlan] = useState<PlanTier>(
    initialCurrentPlan === 'free' ? 'pro' : initialCurrentPlan
  )
  const [loadingPlan, setLoadingPlan] = useState<PlanTier | null>(null)
  const [verifying, setVerifying] = useState(false)
  const [verifyMessage, setVerifyMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const reloadPlan = useCallback(async () => {
    if (!userId) return
    const { data: profile } = await supabase
      .from('profiles')
      .select('seller_plan, subscription_tier')
      .eq('id', userId)
      .maybeSingle()

    const tier: PlanTier =
      profile?.seller_plan === 'pro_max' || profile?.subscription_tier === 'pro_max'
        ? 'pro_max'
        : profile?.seller_plan === 'pro' || profile?.subscription_tier === 'pro'
        ? 'pro'
        : 'free'

    setCurrentPlan(tier)
    setSelectedPlan(tier === 'free' ? 'pro' : tier)
  }, [supabase, userId])

  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search)
    const reference = urlParams.get('reference') || urlParams.get('trxref')

    if (reference) {
      setVerifying(true)
      setError(null)

      fetch(`/api/checkout/paystack/verify?reference=${encodeURIComponent(reference)}`)
        .then(async (res) => {
          const data = await res.json()
          if (res.ok && data.verified) {
            setVerifyMessage(
              data.purpose === 'listing_credit_pack'
                ? `${data.creditedAmount || ''} prepaid listing credits have been added to your account.`
                : 'Subscription payment verified! Your updated commission rate, gifted listing credits, wallet credit, and tools are now active.'
            )
            window.history.replaceState({}, '', '/seller/subscription')
            await reloadPlan()
            router.refresh()
          } else {
            setError(data.message || 'Payment verification failed.')
          }
        })
        .catch(() => {
          setError('Network error while verifying payment with Paystack.')
        })
        .finally(() => {
          setVerifying(false)
        })
    }
  }, [reloadPlan, router])

  const handleUpgrade = async (plan: 'pro' | 'pro_max') => {
    setLoadingPlan(plan)
    setError(null)

    try {
      const amount = plan === 'pro_max' ? 12000 : 5000
      const res = await fetch('/api/checkout/paystack', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount,
          email: userEmail,
          callbackUrl: `${window.location.origin}/seller/subscription`,
          metadata: {
            purpose: 'seller_subscription',
            seller_id: userId,
            plan,
          },
        }),
      })

      const data = await res.json()
      if (res.ok && data.authorization_url) {
        window.location.href = data.authorization_url
      } else {
        setError(data.error || data.message || 'Payment initiation failed.')
      }
    } catch {
      setError('Unable to connect to Paystack payment gateway.')
    } finally {
      setLoadingPlan(null)
    }
  }

  const feeFormatted = `₦${extraListingFeeNaira.toLocaleString()}`

  const COMPARISON_ROWS: Array<{
    label: string
    free: string | boolean
    pro: string | boolean
    proMax: string | boolean
  }> = [
    {
      label: 'Listing Cap',
      free: 'Unlimited',
      pro: 'Unlimited',
      proMax: 'Unlimited',
    },
    {
      label: 'Gifted Free Listings Included',
      free: '5 listings',
      pro: '25 listings',
      proMax: '75 listings',
    },
    {
      label: 'Extra Listings (Beyond Gifted)',
      free: `${feeFormatted} / listing`,
      pro: `${feeFormatted} / listing`,
      proMax: `${feeFormatted} / listing`,
    },
    {
      label: 'Marketplace Sales Commission',
      free: `${standardCommissionRate}%`,
      pro: `${proCommissionRate}%`,
      proMax: `${proCommissionRate}%`,
    },
    {
      label: 'Monthly Ad & Listing Wallet Credit',
      free: '₦0',
      pro: '₦2,500',
      proMax: '₦5,000',
    },
    {
      label: 'Protected Checkout & Abuja Logistics',
      free: true,
      pro: true,
      proMax: true,
    },
    {
      label: 'Bulk CSV Upload, Inventory, CRM & Reports',
      free: false,
      pro: true,
      proMax: true,
    },
    {
      label: 'Promotion Scheduler & Store Promo Codes',
      free: false,
      pro: true,
      proMax: true,
    },
    {
      label: 'Price Monitoring, Profit Calculator & Demand Radar',
      free: false,
      pro: true,
      proMax: true,
    },
    {
      label: 'Price Movement Alerts',
      free: false,
      pro: 'Up to 5 rules',
      proMax: 'Unlimited',
    },
    {
      label: 'Listing Quality Audit & Single Optimiser',
      free: false,
      pro: true,
      proMax: true,
    },
    {
      label: 'Cross-Module Intelligence Recommendations',
      free: false,
      pro: false,
      proMax: true,
    },
    {
      label: 'Pricing Scenario Simulator',
      free: false,
      pro: false,
      proMax: true,
    },
    {
      label: 'Controlled Title A/B Testing & Bulk Optimiser',
      free: false,
      pro: false,
      proMax: true,
    },
    {
      label: 'Multi-Branch Stores & Stock Transfers',
      free: false,
      pro: false,
      proMax: true,
    },
    {
      label: 'Seller Team Accounts, RBAC & Audit Log',
      free: false,
      pro: false,
      proMax: true,
    },
  ]

  return (
    <div className="space-y-6">
      {verifying && (
        <div className="p-4 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-blue-900 dark:text-blue-200 text-xs rounded-2xl font-bold flex items-center gap-3">
          <Loader2 className="w-4 h-4 animate-spin text-blue-600 shrink-0" />
          <span>Confirming Paystack transaction and updating your seller plan...</span>
        </div>
      )}

      {verifyMessage && (
        <div className="p-4 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 text-xs rounded-2xl font-bold flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{verifyMessage}</span>
          </div>
          <Button
            size="sm"
            onClick={() => setVerifyMessage(null)}
            variant="ghost"
            className="text-xs h-7 cursor-pointer"
          >
            Dismiss
          </Button>
        </div>
      )}

      {error && (
        <div className="p-4 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-xs rounded-2xl font-semibold flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-7 text-center space-y-2.5">
        <Badge className="bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800 px-3 py-1 text-xs font-bold">
          Unlimited Pay-Per-Listing + Seller Plans
        </Badge>
        <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
          Transparent Merchant Pricing
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-2xl mx-auto">
          Every tier allows <strong>unlimited listings</strong> — start with your complimentary gifted listings, then publish extra devices anytime for just{' '}
          <strong>{feeFormatted} per listing</strong> from your Seller Wallet. Upgrade to Pro or Pro Max for lower commission, more gifted listings, monthly ad credits, and advanced store tools.
        </p>

        {/* Current Account Credits Bar */}
        <div className="pt-3 flex flex-wrap items-center justify-center gap-3 text-xs">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900 font-bold">
            <Gift className="w-3.5 h-3.5" />
            {remainingGiftedCredits} of {totalGiftedCredits} Gifted Listings Left
          </span>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 font-bold">
            <Wallet className="w-3.5 h-3.5 text-blue-600" />
            Wallet: ₦{walletBalanceNaira.toLocaleString()}
          </span>
          <BuyListingPackModal
            unitFeeNaira={extraListingFeeNaira}
            userEmail={userEmail}
            buttonLabel="Buy Listing Pack"
          />
        </div>
      </div>

      {/* 3-Tier Plan Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch">
        {/* FREE PLAN */}
        <Card
          onClick={() => setSelectedPlan('free')}
          className={`rounded-3xl flex flex-col justify-between p-6 transition cursor-pointer bg-white dark:bg-slate-900 ${
            selectedPlan === 'free'
              ? 'border-2 border-blue-600 shadow-lg'
              : 'border border-slate-200 dark:border-slate-800'
          }`}
        >
          <div className="space-y-5">
            <div>
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-black text-slate-900 dark:text-white">
                  Free Seller
                </h3>
                {currentPlan === 'free' && (
                  <Badge className="bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                    Active Plan
                  </Badge>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Start selling verified tech hardware with zero monthly fee.
              </p>
              <div className="mt-4 flex items-baseline">
                <span className="text-3xl font-black text-slate-900 dark:text-white">
                  ₦0
                </span>
                <span className="text-xs text-slate-400 font-bold ml-1">/ month</span>
              </div>
              <p className="text-[11px] text-blue-600 dark:text-blue-400 font-semibold mt-1">
                {standardCommissionRate}% commission • 5 gifted listings • {feeFormatted}/extra listing
              </p>
            </div>

            <div className="space-y-2.5 text-xs text-slate-600 dark:text-slate-300 border-t border-slate-100 dark:border-slate-800 pt-4">
              {[
                '5 complimentary gifted listings included',
                `Unlimited extra listings at ${feeFormatted} per listing`,
                'Protected checkout & Abuja logistics',
                'In-app buyer enquiries & order dispatch',
                'TechTrust seller verification eligibility',
              ].map((feat) => (
                <div key={feat} className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{feat}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-6">
            <Button
              disabled
              variant="outline"
              className="w-full text-xs font-bold rounded-xl h-11 border-slate-200 dark:border-slate-700"
            >
              {currentPlan === 'free' ? 'Current Active Plan' : 'Included Base Tier'}
            </Button>
          </div>
        </Card>

        {/* SELLER PRO */}
        <Card
          onClick={() => setSelectedPlan('pro')}
          className={`rounded-3xl flex flex-col justify-between p-6 transition cursor-pointer relative bg-white dark:bg-slate-900 ${
            selectedPlan === 'pro'
              ? 'border-2 border-blue-600 ring-4 ring-blue-500/10 shadow-xl'
              : 'border border-slate-200 dark:border-slate-800'
          }`}
        >
          <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-blue-600 text-white text-[10px] font-black uppercase tracking-wider px-3.5 py-0.5 rounded-full">
            MOST POPULAR
          </div>

          <div className="space-y-5">
            <div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <Crown className="w-4 h-4 text-amber-500 fill-amber-400" />
                  <h3 className="text-lg font-black text-slate-900 dark:text-white">
                    Seller Pro
                  </h3>
                </div>
                {currentPlan === 'pro' && (
                  <Badge className="bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                    Active Plan
                  </Badge>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Lower fees, 25 gifted listings, and single-store Business &amp; Intelligence tools.
              </p>
              <div className="mt-4 flex items-baseline">
                <span className="text-3xl font-black text-blue-600 dark:text-blue-400">
                  ₦5,000
                </span>
                <span className="text-xs text-slate-400 font-bold ml-1">/ month</span>
              </div>
              <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-bold mt-1">
                {proCommissionRate}% commission + ₦2,500 wallet credit + 25 gifted listings
              </p>
            </div>

            <div className="space-y-2.5 text-xs text-slate-700 dark:text-slate-300 border-t border-slate-100 dark:border-slate-800 pt-4">
              {[
                `25 gifted listings + unlimited extra at ${feeFormatted}/listing`,
                `${proCommissionRate}% reduced marketplace commission`,
                '₦2,500 monthly Ad & Listing Wallet credit',
                'Bulk CSV import, Inventory Manager, Reports & CRM',
                'Price Monitoring, Profit Calculator & 5 Price Alerts',
                'Buyer Demand Radar & Single-Listing Optimiser',
                'Promotion Scheduler & Store Promo Codes',
              ].map((feat) => (
                <div key={feat} className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                  <span>{feat}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-6">
            <Button
              onClick={(e) => {
                e.stopPropagation()
                handleUpgrade('pro')
              }}
              disabled={
                loadingPlan !== null ||
                currentPlan === 'pro' ||
                currentPlan === 'pro_max' ||
                verifying
              }
              className="w-full bg-blue-600 hover:bg-blue-700 text-white font-black text-xs rounded-xl h-11 gap-2 cursor-pointer"
            >
              {loadingPlan === 'pro' ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> Redirecting...
                </>
              ) : currentPlan === 'pro' ? (
                'Current Active Plan'
              ) : currentPlan === 'pro_max' ? (
                'Included in Pro Max'
              ) : (
                <>
                  Upgrade to Seller Pro <ArrowRight className="w-4 h-4" />
                </>
              )}
            </Button>
          </div>
        </Card>

        {/* SELLER PRO MAX */}
        <Card
          onClick={() => setSelectedPlan('pro_max')}
          className={`rounded-3xl flex flex-col justify-between p-6 transition cursor-pointer bg-white dark:bg-slate-900 ${
            selectedPlan === 'pro_max'
              ? 'border-2 border-purple-600 ring-4 ring-purple-500/10 shadow-xl'
              : 'border border-slate-200 dark:border-slate-800'
          }`}
        >
          <div className="space-y-5">
            <div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                  <h3 className="text-lg font-black text-slate-900 dark:text-white">
                    Seller Pro Max
                  </h3>
                </div>
                {currentPlan === 'pro_max' && (
                  <Badge className="bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                    Active Plan
                  </Badge>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Built for multi-branch Abuja tech retailers, teams, and advanced testing.
              </p>
              <div className="mt-4 flex items-baseline">
                <span className="text-3xl font-black text-purple-600 dark:text-purple-400">
                  ₦12,000
                </span>
                <span className="text-xs text-slate-400 font-bold ml-1">/ month</span>
              </div>
              <p className="text-[11px] text-purple-600 dark:text-purple-400 font-bold mt-1">
                75 gifted listings + ₦5,000 wallet credit + Teams &amp; Branches
              </p>
            </div>

            <div className="space-y-2.5 text-xs text-slate-700 dark:text-slate-300 border-t border-slate-100 dark:border-slate-800 pt-4">
              {[
                `Everything in Seller Pro + 75 gifted listings`,
                '₦5,000 monthly Ad & Listing Wallet credit (2× Pro)',
                'Multi-Branch Store Management & Stock Transfers',
                'Seller Team Roles, RBAC & Activity Audit Log',
                'Cross-Module Intelligence Recommendations',
                'Pricing Scenario Simulator & unlimited alerts',
                'Controlled Title A/B Testing & Bulk Optimiser',
              ].map((feat) => (
                <div key={feat} className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0" />
                  <span>{feat}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-6">
            <Button
              onClick={(e) => {
                e.stopPropagation()
                handleUpgrade('pro_max')
              }}
              disabled={loadingPlan !== null || currentPlan === 'pro_max' || verifying}
              className="w-full bg-purple-600 hover:bg-purple-700 text-white font-black text-xs rounded-xl h-11 gap-2 cursor-pointer"
            >
              {loadingPlan === 'pro_max' ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> Redirecting...
                </>
              ) : currentPlan === 'pro_max' ? (
                'Current Active Plan'
              ) : (
                <>
                  Upgrade to Pro Max <ArrowRight className="w-4 h-4" />
                </>
              )}
            </Button>
          </div>
        </Card>
      </div>

      {/* Side-by-Side Comparison Matrix */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4">
        <div>
          <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight">
            Free vs. Seller Pro vs. Seller Pro Max
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Full capability comparison across listing allowances, fees, intelligence modules, and team operations.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[540px]">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-black uppercase text-slate-400">
                <th className="py-3 pr-4">Capability</th>
                <th className="py-3 px-3 text-center">Free (₦0)</th>
                <th className="py-3 px-3 text-center text-blue-600 dark:text-blue-400">
                  Pro (₦5,000)
                </th>
                <th className="py-3 pl-3 text-center text-purple-600 dark:text-purple-400">
                  Pro Max (₦12,000)
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {COMPARISON_ROWS.map((row) => (
                <tr key={row.label} className="text-slate-700 dark:text-slate-300">
                  <td className="py-3 pr-4 font-semibold text-slate-900 dark:text-white">
                    {row.label}
                  </td>
                  {[row.free, row.pro, row.proMax].map((val, idx) => (
                    <td key={idx} className="py-3 px-3 text-center">
                      {val === true ? (
                        <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mx-auto" />
                      ) : val === false ? (
                        <Minus className="w-4 h-4 text-slate-300 dark:text-slate-700 mx-auto" />
                      ) : (
                        <span
                          className={`font-bold ${
                            idx === 2
                              ? 'text-purple-600 dark:text-purple-400'
                              : idx === 1
                              ? 'text-blue-600 dark:text-blue-400'
                              : 'text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {val}
                        </span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Commercial Continuity, Expiry & Credit Policy (Item 8 / Test Scenario #12) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs space-y-3 text-xs">
        <h3 className="text-sm font-black text-slate-900 dark:text-white">
          Billing, Expiry &amp; Listing Continuity Policy
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-slate-600 dark:text-slate-300 leading-relaxed">
          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 space-y-1">
            <p className="font-bold text-slate-900 dark:text-white">
              If Your Plan Expires or Downgrades
            </p>
            <p className="text-[11px]">
              Your existing published listings stay live and all open orders and pending payouts continue unaffected. New orders revert to the Free commission rate (7%) and paid-tier tools pause until renewed.
            </p>
          </div>
          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 space-y-1">
            <p className="font-bold text-slate-900 dark:text-white">
              Unlimited Listings &amp; Gifted Credits
            </p>
            <p className="text-[11px]">
              Every tier includes unlimited product listings. Gifted credits (5 Free, 25 Pro, 75 Pro Max + any admin gifts or prepaid packs) are used first; additional listings deduct ₦{extraListingFeeNaira.toLocaleString()} from your Seller Wallet.
            </p>
          </div>
          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 space-y-1">
            <p className="font-bold text-slate-900 dark:text-white">
              Ad &amp; Listing Credits
            </p>
            <p className="text-[11px]">
              Monthly promotional wallet bonuses and gifted listing credits are marketplace credits for ads and listing fees only — they have no cash withdrawal value. Essential inventory and basic sales reports remain free on all plans.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
