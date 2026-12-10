'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  updateSellerSubscription,
  adminGiftListingCredits,
} from '@/app/admin/actions'
import { Button } from '@/components/ui/button'
import {
  Crown,
  ShieldCheck,
  X,
  Loader2,
  Check,
  Gift,
  CheckCircle2,
} from 'lucide-react'

type PlanTier = 'free' | 'pro' | 'pro_max'

interface ManagePlanModalProps {
  seller: {
    id: string
    business_name?: string | null
    full_name?: string | null
    email?: string | null
    tier: PlanTier
    remainingFreeCredits: number
    totalGiftedAndPackCredits: number
    adminGiftedCredits: number
    walletBalanceNaira: number
  }
}

export function ManagePlanModal({ seller }: ManagePlanModalProps) {
  const router = useRouter()
  const [isOpen, setIsOpen] = useState(false)
  const [plan, setPlan] = useState<PlanTier>(seller.tier)
  const [savingPlan, setSavingPlan] = useState(false)

  // Gift Extra Listings state
  const [giftAmount, setGiftAmount] = useState<number>(10)
  const [giftReason, setGiftReason] = useState<string>('Complimentary extra listings gift')
  const [gifting, setGifting] = useState(false)
  const [feedback, setFeedback] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const sellerName = seller.business_name || seller.full_name || 'Vendor'

  async function handleSavePlan() {
    setSavingPlan(true)
    setErrorMsg(null)
    setFeedback(null)
    const defaultCredits = plan === 'pro_max' ? 75 : plan === 'pro' ? 25 : 5
    const res = await updateSellerSubscription(seller.id, plan, defaultCredits)
    setSavingPlan(false)

    if (res.success) {
      setFeedback(`Plan updated to ${plan === 'pro_max' ? 'Seller Pro Max' : plan === 'pro' ? 'Seller Pro' : 'Free Seller'}.`)
      router.refresh()
    } else {
      setErrorMsg(res.error || 'Failed to update plan')
    }
  }

  async function handleGiftCredits() {
    setGifting(true)
    setErrorMsg(null)
    setFeedback(null)
    const res = await adminGiftListingCredits({
      sellerId: seller.id,
      creditsToAdd: giftAmount,
      reason: giftReason,
    })
    setGifting(false)

    if (res.success) {
      setFeedback(`Gifted +${res.creditsAdded} extra free listing credits to ${sellerName}!`)
      router.refresh()
    } else {
      setErrorMsg(res.error || 'Failed to gift listing credits')
    }
  }

  return (
    <>
      <Button
        size="sm"
        variant="outline"
        onClick={() => {
          setIsOpen(true)
          setFeedback(null)
          setErrorMsg(null)
        }}
        className="text-xs font-bold h-8 px-3 rounded-xl border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
      >
        Manage &amp; Gift
      </Button>

      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs animate-in fade-in"
            onClick={() => setIsOpen(false)}
          />

          <div className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-2xl z-10 space-y-5 animate-in zoom-in-95 duration-150 text-slate-900 dark:text-slate-100 text-left">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h3 className="font-black text-sm">Manage Merchant Tier &amp; Gift Listings</h3>
                <p className="text-xs text-slate-400 mt-0.5 truncate max-w-[320px]">
                  {sellerName} • {seller.email || 'No email'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {feedback && (
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{feedback}</span>
              </div>
            )}

            {errorMsg && (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs font-bold text-red-700 dark:text-red-300">
                {errorMsg}
              </div>
            )}

            {/* Section 1: Plan Tier Selector (Free / Pro / Pro Max) */}
            <div className="space-y-2.5">
              <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                1. Subscription Tier
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {/* Free */}
                <button
                  type="button"
                  onClick={() => setPlan('free')}
                  className={`p-3 rounded-2xl border text-left cursor-pointer transition space-y-1.5 ${
                    plan === 'free'
                      ? 'border-slate-900 dark:border-slate-100 bg-slate-50 dark:bg-slate-800/80 ring-1 ring-slate-900 dark:ring-slate-100'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-xs">Free</span>
                    {plan === 'free' && <Check className="w-3.5 h-3.5 text-blue-600" />}
                  </div>
                  <p className="text-base font-black">₦0<span className="text-[10px] text-slate-400 font-normal">/mo</span></p>
                  <span className="text-[10px] text-slate-400 block">7% fee • 5 gifted</span>
                </button>

                {/* Pro */}
                <button
                  type="button"
                  onClick={() => setPlan('pro')}
                  className={`p-3 rounded-2xl border text-left cursor-pointer transition space-y-1.5 ${
                    plan === 'pro'
                      ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/40 ring-1 ring-blue-600'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-xs text-blue-600 dark:text-blue-400 flex items-center gap-1">
                      <Crown className="w-3 h-3 fill-amber-400 text-amber-500" /> Pro
                    </span>
                    {plan === 'pro' && <Check className="w-3.5 h-3.5 text-blue-600" />}
                  </div>
                  <p className="text-base font-black text-blue-600 dark:text-blue-400">
                    ₦5k<span className="text-[10px] text-slate-400 font-normal">/mo</span>
                  </p>
                  <span className="text-[10px] text-blue-700 dark:text-blue-300 block">5% fee • 25 gifted</span>
                </button>

                {/* Pro Max */}
                <button
                  type="button"
                  onClick={() => setPlan('pro_max')}
                  className={`p-3 rounded-2xl border text-left cursor-pointer transition space-y-1.5 ${
                    plan === 'pro_max'
                      ? 'border-purple-600 bg-purple-50/50 dark:bg-purple-950/40 ring-1 ring-purple-600'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-xs text-purple-600 dark:text-purple-400 flex items-center gap-1">
                      <ShieldCheck className="w-3 h-3" /> Pro Max
                    </span>
                    {plan === 'pro_max' && <Check className="w-3.5 h-3.5 text-purple-600" />}
                  </div>
                  <p className="text-base font-black text-purple-600 dark:text-purple-400">
                    ₦12k<span className="text-[10px] text-slate-400 font-normal">/mo</span>
                  </p>
                  <span className="text-[10px] text-purple-700 dark:text-purple-300 block">5% • 75 gifted • Max</span>
                </button>
              </div>

              <Button
                type="button"
                onClick={handleSavePlan}
                disabled={savingPlan}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs h-10 rounded-xl cursor-pointer gap-2"
              >
                {savingPlan ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> Updating Plan...
                  </>
                ) : (
                  <span>Apply Subscription Tier</span>
                )}
              </Button>
            </div>

            {/* Section 2: Gift Extra Free Listings */}
            <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider flex items-center gap-1.5">
                  <Gift className="w-3.5 h-3.5" /> 2. Gift Extra Free Listings
                </label>
                <span className="text-[11px] font-bold text-slate-500">
                  Current: {seller.remainingFreeCredits} left ({seller.adminGiftedCredits} gifted)
                </span>
              </div>

              <div className="grid grid-cols-4 gap-2">
                {[5, 10, 25, 50].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setGiftAmount(preset)}
                    className={`py-2 rounded-xl border text-xs font-bold transition cursor-pointer ${
                      giftAmount === preset
                        ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    +{preset}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={giftAmount}
                  onChange={(e) => setGiftAmount(Math.max(1, Math.min(500, Number(e.target.value) || 1)))}
                  className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold"
                  placeholder="Count"
                />
                <input
                  type="text"
                  value={giftReason}
                  onChange={(e) => setGiftReason(e.target.value)}
                  className="sm:col-span-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-medium"
                  placeholder="Gift note (e.g. Launch bonus)"
                />
              </div>

              <Button
                type="button"
                onClick={handleGiftCredits}
                disabled={gifting}
                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs h-10 rounded-xl cursor-pointer gap-2"
              >
                {gifting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> Gifting Listings...
                  </>
                ) : (
                  <>
                    <Gift className="w-3.5 h-3.5" />
                    <span>Gift +{giftAmount} Free Listings Now</span>
                  </>
                )}
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
