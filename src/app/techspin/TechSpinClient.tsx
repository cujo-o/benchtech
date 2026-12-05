'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Disc,
  Ticket,
  Copy,
  Check,
  Clock,
  Loader2,
  AlertTriangle,
  ShoppingBag,
} from 'lucide-react'

const WHEEL_SEGMENTS = [
  { label: 'Free Abuja Delivery', color: 'bg-blue-600' },
  { label: '₦2,000 Off', color: 'bg-emerald-600' },
  { label: '₦5,000 Voucher', color: 'bg-indigo-600' },
  { label: '₦1,000 Off', color: 'bg-sky-600' },
  { label: 'Try Tomorrow', color: 'bg-slate-600' },
]

interface RewardItem {
  id: string
  code: string
  label: string
  expiresAt: string | null
  createdAt: string
}

export function TechSpinClient({
  initialNextEligibleAt,
  recentRewards,
}: {
  initialNextEligibleAt: string | null
  recentRewards: RewardItem[]
}) {
  const router = useRouter()
  const [spinning, setSpinning] = useState(false)
  const [rotation, setRotation] = useState(0)
  const [nextEligibleAt, setNextEligibleAt] = useState(initialNextEligibleAt)
  const [result, setResult] = useState<{
    won: boolean
    label: string
    code: string | null
    expiresAt: string | null
  } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [copiedCode, setCopiedCode] = useState<string | null>(null)

  const canSpin = !nextEligibleAt || new Date(nextEligibleAt) <= new Date()

  async function handleSpin() {
    if (spinning || !canSpin) return
    setSpinning(true)
    setError(null)
    setResult(null)

    try {
      const res = await fetch('/api/techspin/spin', { method: 'POST' })
      const data = await res.json()

      if (!res.ok) {
        setError(data.error || 'Unable to spin right now.')
        if (data.nextEligibleAt) setNextEligibleAt(data.nextEligibleAt)
        setSpinning(false)
        return
      }

      const segmentAngle = 360 / WHEEL_SEGMENTS.length
      const idx = Number(data.prizeIndex || 0) % WHEEL_SEGMENTS.length
      setRotation((prev) => prev + 1440 + (360 - idx * segmentAngle))

      setTimeout(() => {
        setResult({
          won: Boolean(data.won),
          label: String(data.label || ''),
          code: data.code || null,
          expiresAt: data.expiresAt || null,
        })
        setNextEligibleAt(
          new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
        )
        setSpinning(false)
        router.refresh()
      }, 1800)
    } catch {
      setError('Network error while contacting rewards server.')
      setSpinning(false)
    }
  }

  async function copyCode(code: string) {
    try {
      await navigator.clipboard.writeText(code)
      setCopiedCode(code)
      setTimeout(() => setCopiedCode(null), 2000)
    } catch {}
  }

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-7 shadow-xs text-center space-y-6">
        <div className="space-y-1.5">
          <Badge className="bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 text-[10px] font-bold uppercase">
            1 Free Spin Every 24 Hours
          </Badge>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
            BenchTech Daily Rewards
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Win real single-use checkout vouchers and free Abuja delivery codes verified server-side.
          </p>
        </div>

        {/* Visual Wheel Indicator */}
        <div className="relative w-56 h-56 sm:w-64 sm:h-64 mx-auto flex items-center justify-center">
          <div className="absolute -top-2.5 z-10 w-0 h-0 border-l-[10px] border-r-[10px] border-t-[16px] border-l-transparent border-r-transparent border-t-blue-600" />
          <div
            style={{
              transform: `rotate(${rotation}deg)`,
              transition: spinning
                ? 'transform 1.8s cubic-bezier(0.2, 0.8, 0.2, 1)'
                : undefined,
            }}
            className="w-full h-full rounded-full border-8 border-slate-200 dark:border-slate-800 bg-slate-900 text-white flex flex-col items-center justify-center p-6 shadow-lg relative overflow-hidden"
          >
            <div className="grid grid-cols-1 gap-1.5 text-[11px] font-bold text-center">
              {WHEEL_SEGMENTS.map((seg) => (
                <span
                  key={seg.label}
                  className={`px-2.5 py-1 rounded-full ${seg.color} text-white`}
                >
                  {seg.label}
                </span>
              ))}
            </div>
          </div>
        </div>

        {error && (
          <div className="max-w-md mx-auto p-3.5 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs font-semibold text-red-700 dark:text-red-300 flex items-center justify-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {result && (
          <div
            className={`max-w-md mx-auto p-4 rounded-2xl border space-y-2.5 ${
              result.won
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800'
                : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700'
            }`}
          >
            <p className="text-sm font-black text-slate-900 dark:text-white">
              {result.won ? `You won: ${result.label}` : result.label}
            </p>
            {result.code && (
              <div className="flex items-center justify-center gap-2">
                <span className="px-3.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 font-mono text-sm font-black text-emerald-700 dark:text-emerald-300">
                  {result.code}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => copyCode(result.code!)}
                  className="h-9 rounded-xl text-xs font-bold gap-1 cursor-pointer"
                >
                  {copiedCode === result.code ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedCode === result.code ? 'Copied' : 'Copy'}</span>
                </Button>
              </div>
            )}
            {result.won && (
              <Link href="/checkout" className="inline-block pt-1">
                <Button
                  size="sm"
                  className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl h-9 px-4 gap-1.5 cursor-pointer"
                >
                  <ShoppingBag className="w-3.5 h-3.5" />
                  <span>Redeem at Checkout</span>
                </Button>
              </Link>
            )}
          </div>
        )}

        <div className="pt-1">
          <Button
            type="button"
            disabled={spinning || !canSpin}
            onClick={handleSpin}
            className="bg-blue-600 hover:bg-blue-700 text-white font-black text-sm h-12 px-8 rounded-2xl gap-2 cursor-pointer"
          >
            {spinning ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Drawing Reward...</span>
              </>
            ) : !canSpin ? (
              <>
                <Clock className="w-4 h-4" />
                <span>Daily Spin Used — Come Back Tomorrow</span>
              </>
            ) : (
              <>
                <Disc className="w-4 h-4" />
                <span>Spin for Today&apos;s Reward</span>
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Issued Rewards History */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4">
        <h2 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
          <Ticket className="w-4 h-4 text-blue-600" />
          <span>Your Recent Reward Vouchers</span>
        </h2>

        {recentRewards.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-4">
            Spin the wheel above to receive your first redeemable code.
          </p>
        ) : (
          <div className="space-y-2.5">
            {recentRewards.map((rw) => (
              <div
                key={rw.id}
                className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div>
                  <p className="font-bold text-slate-900 dark:text-white">
                    {rw.label}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Valid until{' '}
                    {rw.expiresAt
                      ? new Date(rw.expiresAt).toLocaleDateString('en-NG')
                      : '7 days'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-black text-blue-600 dark:text-blue-400">
                    {rw.code}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => copyCode(rw.code)}
                    className="h-9 rounded-xl text-xs font-bold cursor-pointer"
                  >
                    {copiedCode === rw.code ? 'Copied' : 'Copy'}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
