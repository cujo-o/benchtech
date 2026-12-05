'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  ShieldCheck,
  Truck,
  CheckCircle2,
  CreditCard,
  Loader2,
  AlertTriangle,
  Headphones,
} from 'lucide-react'

export function TechPassClient({
  userEmail,
  isActive,
  expiresAt,
  justActivated,
}: {
  userEmail: string
  isActive: boolean
  expiresAt: string | null
  justActivated: boolean
}) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubscribe() {
    if (loading) return
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/checkout/paystack', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: userEmail,
          callbackUrl: '/subscription',
          metadata: { purpose: 'techpass_buyer' },
        }),
      })
      const data = await res.json()
      if (!res.ok || !data.authorization_url) {
        setError(data.error || 'Could not start TechPass checkout.')
        setLoading(false)
        return
      }
      window.location.href = data.authorization_url
    } catch {
      setError('Network error while connecting to Paystack.')
      setLoading(false)
    }
  }

  return (
    <div className="space-y-6">
      {justActivated && (
        <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-bold text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>TechPass Membership activated! Free Abuja courier delivery is now live on your checkout.</span>
        </div>
      )}

      <div className="bg-slate-900 text-white rounded-3xl p-6 sm:p-8 border border-slate-800 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Badge className="bg-blue-600/20 text-blue-300 border border-blue-500/30 text-[10px] font-bold uppercase">
            Buyer Membership
          </Badge>
          {isActive && (
            <Badge className="bg-emerald-600 text-white text-[10px] font-bold">
              Active until{' '}
              {expiresAt ? new Date(expiresAt).toLocaleDateString('en-NG') : ''}
            </Badge>
          )}
        </div>

        <div className="space-y-2 max-w-2xl">
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
            TechPass Abuja
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            Built for buyers who shop regularly across Abuja tech plazas. Enjoy ₦0 standard Abuja courier delivery automatically applied at checkout plus priority dispute &amp; verification assistance.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-1 text-xs">
          <div className="p-4 rounded-2xl bg-slate-800/70 border border-slate-700/80 space-y-1.5">
            <Truck className="w-5 h-5 text-sky-400" />
            <p className="font-black text-white">₦0 Abuja Dispatch</p>
            <p className="text-[11px] text-slate-300">
              Standard courier delivery fees automatically waived on every order.
            </p>
          </div>
          <div className="p-4 rounded-2xl bg-slate-800/70 border border-slate-700/80 space-y-1.5">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
            <p className="font-black text-white">Full Inspection Protection</p>
            <p className="text-[11px] text-slate-300">
              Same strict Handover OTP and buyer protection window on every order.
            </p>
          </div>
          <div className="p-4 rounded-2xl bg-slate-800/70 border border-slate-700/80 space-y-1.5">
            <Headphones className="w-5 h-5 text-blue-400" />
            <p className="font-black text-white">Priority Operations Queue</p>
            <p className="text-[11px] text-slate-300">
              Faster human ticket handling on order checks and refund requests.
            </p>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs font-semibold text-red-700 dark:text-red-300 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
            Monthly Plan
          </p>
          <p className="text-3xl font-black text-slate-900 dark:text-white">
            ₦2,500{' '}
            <span className="text-xs font-semibold text-slate-400">/ 30 days</span>
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Pays for itself on your very first Abuja delivery order.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          {isActive ? (
            <Link href="/products">
              <Button className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold h-11 px-6 rounded-xl cursor-pointer">
                Shop with Free Delivery
              </Button>
            </Link>
          ) : (
            <Button
              type="button"
              disabled={loading}
              onClick={handleSubscribe}
              className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-black h-11 px-6 rounded-xl gap-2 cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Connecting to Paystack...</span>
                </>
              ) : (
                <>
                  <CreditCard className="w-4 h-4" />
                  <span>Activate TechPass — ₦2,500</span>
                </>
              )}
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
