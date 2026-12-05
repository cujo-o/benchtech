'use client'

import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import {
  Check,
  Crown,
  ArrowRight,
  Loader2,
  AlertCircle,
  CheckCircle2,
  ShieldCheck,
} from 'lucide-react'

type PlanTier = 'free' | 'pro' | 'pro_max'

export default function SellerSubscriptionPage() {
  const router = useRouter()
  const supabase = createClient()

  const [currentPlan, setCurrentPlan] = useState<PlanTier>('free')
  const [selectedPlan, setSelectedPlan] = useState<PlanTier>('pro')
  const [loadingPlan, setLoadingPlan] = useState<PlanTier | null>(null)
  const [verifying, setVerifying] = useState(false)
  const [verifyMessage, setVerifyMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [userEmail, setUserEmail] = useState('')
  const [userId, setUserId] = useState('')

  const loadSeller = useCallback(async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) return
    setUserId(user.id)
    setUserEmail(user.email || '')

    const { data: profile } = await supabase
      .from('profiles')
      .select('seller_plan, subscription_tier')
      .eq('id', user.id)
      .maybeSingle()

    const tier: PlanTier =
      profile?.seller_plan === 'pro_max' || profile?.subscription_tier === 'pro_max'
        ? 'pro_max'
        : profile?.seller_plan === 'pro' || profile?.subscription_tier === 'pro'
        ? 'pro'
        : 'free'

    setCurrentPlan(tier)
    setSelectedPlan(tier === 'free' ? 'pro' : tier)
  }, [supabase])

  useEffect(() => {
    loadSeller()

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
              'Subscription payment verified! Your updated commission rate, listing slots, and Intelligence Centre tools are now active.'
            )
            window.history.replaceState({}, '', '/seller/subscription')
            await loadSeller()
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
  }, [loadSeller, router])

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
          Seller Plans &amp; Intelligence Suite
        </Badge>
        <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
          Transparent Merchant Pricing
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-2xl mx-auto">
          Essential order processing, escrow protection, and Abuja delivery coordination are always included on every tier. Upgrade for lower commission and the full Seller Intelligence Centre.
        </p>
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
                Standard 7% marketplace commission • Up to 10 listings
              </p>
            </div>

            <div className="space-y-2.5 text-xs text-slate-600 dark:text-slate-300 border-t border-slate-100 dark:border-slate-800 pt-4">
              {[
                'Up to 10 active hardware listings',
                'Full escrow checkout & Abuja logistics',
                'In-app buyer enquiries & order dispatch',
                'TechTrust seller verification eligibility',
                'Basic listing quality tips',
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
                Lower fees + standard Seller Intelligence &amp; Pro Business Suite.
              </p>
              <div className="mt-4 flex items-baseline">
                <span className="text-3xl font-black text-blue-600 dark:text-blue-400">
                  ₦5,000
                </span>
                <span className="text-xs text-slate-400 font-bold ml-1">/ month</span>
              </div>
              <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-bold mt-1">
                Reduced 5% commission + ₦2,500 ad credit + 25 listings
              </p>
            </div>

            <div className="space-y-2.5 text-xs text-slate-700 dark:text-slate-300 border-t border-slate-100 dark:border-slate-800 pt-4">
              {[
                '25 active listing slots + Bulk CSV import',
                '5% reduced marketplace commission',
                '₦2,500 monthly Sponsored Search credit',
                'Price Monitoring & Profit Calculator',
                'Buyer Demand Radar & Listing Optimiser',
                'Advanced Promotion Scheduler & Promo Codes',
                'Inventory Manager, Reports & Customer CRM',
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
              disabled={loadingPlan !== null || currentPlan === 'pro' || currentPlan === 'pro_max' || verifying}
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
                Built for multi-branch Abuja tech retailers and high-volume teams.
              </p>
              <div className="mt-4 flex items-baseline">
                <span className="text-3xl font-black text-purple-600 dark:text-purple-400">
                  ₦12,000
                </span>
                <span className="text-xs text-slate-400 font-bold ml-1">/ month</span>
              </div>
              <p className="text-[11px] text-purple-600 dark:text-purple-400 font-bold mt-1">
                100 listings + ₦5,000 ad credit + Full Intelligence &amp; Teams
              </p>
            </div>

            <div className="space-y-2.5 text-xs text-slate-700 dark:text-slate-300 border-t border-slate-100 dark:border-slate-800 pt-4">
              {[
                'Everything in Seller Pro + 100 active listings',
                '₦5,000 monthly promotional credit',
                'Cross-module Intelligence Recommendations',
                'Pricing Scenario Simulator & unlimited alerts',
                'Controlled Listing A/B Testing & Bulk Optimiser',
                'Multi-Branch Store Management & Stock Transfers',
                'Seller Team Roles, RBAC & Activity Audit Log',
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
    </div>
  )
}
