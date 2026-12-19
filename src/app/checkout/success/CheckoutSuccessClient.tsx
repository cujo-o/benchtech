'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useCartStore } from '@/lib/store/useCartStore'
import { Button } from '@/components/ui/button'
import {
  CheckCircle2,
  Loader2,
  AlertTriangle,
  Package,
  ShieldCheck,
  ArrowRight,
} from 'lucide-react'

interface VerificationState {
  status: 'loading' | 'verified' | 'error'
  orderId?: string
  orderNumber?: string
  orderCount?: number
  message?: string
}

export function CheckoutSuccessClient({ reference }: { reference: string }) {
  const clearCart = useCartStore((s) => s.clearCart)
  const [state, setState] = useState<VerificationState>({
    status: reference ? 'loading' : 'error',
    message: reference ? undefined : 'No payment reference was provided.',
  })

  useEffect(() => {
    if (!reference) return
    let active = true

    async function verify() {
      try {
        const res = await fetch(
          `/api/checkout/paystack/verify?reference=${encodeURIComponent(reference)}`,
          { cache: 'no-store' }
        )
        const data = await res.json()
        if (!active) return

        if (res.ok && data.verified) {
          clearCart()
          setState({
            status: 'verified',
            orderId: data.orderId,
            orderNumber: data.orderNumber,
            orderCount: Array.isArray(data.orderIds) ? data.orderIds.length : 1,
          })
        } else {
          setState({
            status: 'error',
            message:
              data.message ||
              'We could not confirm this transaction yet. If you were charged, contact support with your reference.',
          })
        }
      } catch {
        if (!active) return
        setState({
          status: 'error',
          message:
            'Network error while confirming payment. Please refresh this page in a moment.',
        })
      }
    }

    verify()
    return () => {
      active = false
    }
  }, [reference, clearCart])

  if (state.status === 'loading') {
    return (
      <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 text-center space-y-4 shadow-xs">
        <div className="w-14 h-14 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center mx-auto">
          <Loader2 className="w-7 h-7 animate-spin" />
        </div>
        <h1 className="text-lg font-black text-slate-900 dark:text-white">
          Verifying Payment with Paystack
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
          Confirming server-side payment authorization and recording your protected order. Please do not close this tab.
        </p>
        <p className="text-[11px] font-mono text-slate-400 break-all">
          Ref: {reference}
        </p>
      </div>
    )
  }

  if (state.status === 'error') {
    return (
      <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900/70 rounded-3xl p-8 text-center space-y-5 shadow-xs">
        <div className="w-14 h-14 rounded-2xl bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto">
          <AlertTriangle className="w-7 h-7" />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-lg font-black text-slate-900 dark:text-white">
            Payment Verification Pending
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            {state.message}
          </p>
          {reference && (
            <p className="text-[11px] font-mono text-slate-400 pt-1 break-all">
              Reference: {reference}
            </p>
          )}
        </div>
        <div className="flex flex-col sm:flex-row gap-2.5">
          <Button
            type="button"
            onClick={() => window.location.reload()}
            className="flex-1 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold h-11 rounded-xl cursor-pointer"
          >
            Retry Verification
          </Button>
          <Link href="/orders" className="flex-1">
            <Button
              type="button"
              variant="outline"
              className="w-full text-xs font-bold h-11 rounded-xl cursor-pointer"
            >
              View My Orders
            </Button>
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-lg w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 text-center space-y-5 shadow-xs">
      <div className="w-14 h-14 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
        <CheckCircle2 className="w-8 h-8" />
      </div>

      <div className="space-y-1.5">
        <h1 className="text-xl font-black text-slate-900 dark:text-white">
          Order Confirmed &amp; Buyer Protected
        </h1>
        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          Your payment has been verified on our server. Your funds are held safely until delivery handover is confirmed with your 6-digit OTP.
        </p>
      </div>

      <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 text-left space-y-2 text-xs">
        {state.orderNumber && (
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500 dark:text-slate-400">Order Reference</span>
            <span className="font-mono font-black text-slate-900 dark:text-white">
              {state.orderNumber}
            </span>
          </div>
        )}
        {state.orderCount && state.orderCount > 1 && (
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500 dark:text-slate-400">Multi-Seller Orders</span>
            <span className="font-bold text-blue-600 dark:text-blue-400">
              {state.orderCount} separate seller orders created
            </span>
          </div>
        )}
        <div className="flex items-center justify-between gap-2">
          <span className="text-slate-500 dark:text-slate-400">Payment Ref</span>
          <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300 truncate max-w-[200px]">
            {reference}
          </span>
        </div>
        <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex items-start gap-2 text-[11px] text-emerald-700 dark:text-emerald-300">
          <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            Keep your 6-digit Handover OTP private on your order page until you physically inspect your item.
          </span>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
        <Link
          href={state.orderId ? `/orders/${state.orderId}` : '/orders'}
          className="flex-1"
        >
          <Button className="w-full bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold h-11 rounded-xl gap-1.5 cursor-pointer">
            <Package className="w-4 h-4" />
            <span>Track Order &amp; View OTP</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Button>
        </Link>
        <Link href="/feed" className="flex-1">
          <Button
            variant="outline"
            className="w-full text-xs font-bold h-11 rounded-xl cursor-pointer"
          >
            Continue Shopping
          </Button>
        </Link>
      </div>
    </div>
  )
}
