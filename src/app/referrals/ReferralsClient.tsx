'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Users, Copy, Check, Share2, Gift } from 'lucide-react'

interface ReferralRow {
  id: string
  refereeLabel: string
  status: string
  createdAt: string
}

export function ReferralsClient({
  referralCode,
  referrals,
}: {
  referralCode: string
  referrals: ReferralRow[]
}) {
  const [copied, setCopied] = useState(false)
  const shareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/register?ref=${referralCode}`
      : `https://shopbenchtech.com/register?ref=${referralCode}`

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(shareUrl)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {}
  }

  async function handleShare() {
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: 'BenchTech Abuja — Verified Tech Marketplace',
          text: `Shop verified laptops, phones, and gadgets in Abuja with physical inspection protection. Use my invite code ${referralCode}:`,
          url: shareUrl,
        })
        return
      } catch {}
    }
    handleCopy()
  }

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-7 shadow-xs space-y-5">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-blue-600 text-white flex items-center justify-center shrink-0">
            <Gift className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
              Invite Friends to BenchTech Abuja
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Share your personal referral link with friends, colleagues, or Abuja tech dealers. Track every verified signup below.
            </p>
          </div>
        </div>

        <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-black uppercase tracking-wider text-slate-400">
              Your Referral Code
            </span>
            <span className="font-mono text-base font-black text-blue-600 dark:text-blue-400">
              {referralCode}
            </span>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              readOnly
              value={shareUrl}
              aria-label="Referral link"
              className="flex-1 h-11 px-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-700 dark:text-slate-300"
            />
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={handleCopy}
                className="flex-1 sm:flex-none h-11 px-4 rounded-xl text-xs font-bold gap-1.5 cursor-pointer"
              >
                {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                <span>{copied ? 'Copied' : 'Copy Link'}</span>
              </Button>
              <Button
                type="button"
                onClick={handleShare}
                className="flex-1 sm:flex-none h-11 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold gap-1.5 cursor-pointer"
              >
                <Share2 className="w-4 h-4" />
                <span>Share</span>
              </Button>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <h2 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Users className="w-4 h-4 text-blue-600" />
            <span>Your Invited Members</span>
          </h2>
          <Badge variant="outline" className="text-xs font-bold">
            {referrals.length} Invited
          </Badge>
        </div>

        {referrals.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-6">
            No signups via your referral link yet. Share your link above to get started.
          </p>
        ) : (
          <div className="space-y-2.5">
            {referrals.map((ref) => (
              <div
                key={ref.id}
                className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs"
              >
                <div>
                  <p className="font-bold text-slate-900 dark:text-white">
                    {ref.refereeLabel}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Joined {new Date(ref.createdAt).toLocaleDateString('en-NG')}
                  </p>
                </div>
                <Badge className="capitalize text-[10px] font-bold">
                  {ref.status.replace(/_/g, ' ')}
                </Badge>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
