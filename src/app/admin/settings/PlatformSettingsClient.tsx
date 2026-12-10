'use client'

import { useState } from 'react'
import { adminSavePlatformSettings } from '@/app/admin/actions'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Settings,
  ShieldCheck,
  Percent,
  CheckCircle2,
  Loader2,
  Truck,
  AlertTriangle,
} from 'lucide-react'

interface PlatformSettingsProps {
  initialSettings: {
    standardCommission: number
    proCommission: number
    adSaleFee: number
    extraListingFeeNaira: number
    inspectionDays: number
    highValueThreshold: number
    minWithdrawalAmount: number
    abujaDispatchFee: number
    deliveryPartnerSplitPercent: number
    approvedProofMethod: 'otp' | 'otp_and_photo' | 'otp_or_signature'
    lastUpdated?: string | null
  }
}

export function PlatformSettingsClient({
  initialSettings,
}: PlatformSettingsProps) {
  const [saving, setSaving] = useState(false)
  const [savedBanner, setSavedBanner] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setSaving(true)
    setSavedBanner(false)
    setErrorMsg(null)

    try {
      const formData = new FormData(e.currentTarget)
      const res = await adminSavePlatformSettings(formData)
      if (res?.success) {
        setSavedBanner(true)
      } else {
        setErrorMsg('Failed to save platform settings.')
      }
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to save platform settings.'
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Settings className="w-6 h-6 text-blue-600 dark:text-blue-400" />
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900 dark:text-white">
              Platform Economics &amp; Policy Settings
            </h1>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Live policy values used by checkout pricing, buyer protection timers, delivery partner earnings, and seller payouts.
          </p>
        </div>

        {initialSettings.lastUpdated && (
          <Badge variant="outline" className="text-[10px] font-bold shrink-0">
            Updated{' '}
            {new Date(initialSettings.lastUpdated).toLocaleDateString('en-NG')}
          </Badge>
        )}
      </div>

      {savedBanner && (
        <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-bold text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>
            Settings saved and applied across checkout, delivery verification, and payouts.
          </span>
        </div>
      )}

      {errorMsg && (
        <div className="p-4 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs font-bold text-red-700 dark:text-red-300 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-7 shadow-xs space-y-6"
      >
        {/* Commission & Fee Structure */}
        <div className="space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-2.5">
            <Percent className="w-4 h-4 text-blue-600" />
            <h2 className="text-sm font-black text-slate-900 dark:text-white">
              Commission &amp; Fee Structure
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <div>
              <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                Standard Seller Commission (%)
              </label>
              <input
                type="number"
                step="0.5"
                min="0"
                max="50"
                name="standardCommission"
                defaultValue={initialSettings.standardCommission}
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold"
              />
            </div>

            <div>
              <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                Pro &amp; Pro Max Commission (%)
              </label>
              <input
                type="number"
                step="0.5"
                min="0"
                max="50"
                name="proCommission"
                defaultValue={initialSettings.proCommission}
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold"
              />
            </div>

            <div>
              <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                Pay-When-You-Sell Ad Fee (%)
              </label>
              <input
                type="number"
                step="0.5"
                min="0"
                max="30"
                name="adSaleFee"
                defaultValue={initialSettings.adSaleFee}
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold"
              />
            </div>

            <div>
              <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                Extra Listing Fee (₦ / listing)
              </label>
              <input
                type="number"
                step="50"
                min="0"
                max="5000"
                name="extraListingFeeNaira"
                defaultValue={initialSettings.extraListingFeeNaira}
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold"
              />
              <p className="text-[10px] text-slate-400 mt-1">
                Recommended ₦250–₦300 after gifted credits are used.
              </p>
            </div>
          </div>
        </div>

        {/* Buyer Protection, Delivery Partner Split & Risk Thresholds */}
        <div className="space-y-4 pt-2">
          <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-2.5">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <h2 className="text-sm font-black text-slate-900 dark:text-white">
              Buyer Protection, Delivery &amp; Payout Policy
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                Buyer Protection Window After Verified Delivery (Days)
              </label>
              <input
                type="number"
                min="1"
                max="30"
                name="inspectionDays"
                defaultValue={initialSettings.inspectionDays}
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold"
              />
            </div>

            <div>
              <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                Approved Delivery Proof Requirement
              </label>
              <select
                name="approvedProofMethod"
                defaultValue={initialSettings.approvedProofMethod}
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold"
              >
                <option value="otp">6-Digit Buyer Handover OTP</option>
                <option value="otp_and_photo">6-Digit OTP + Delivery Photo Required</option>
                <option value="otp_or_signature">6-Digit OTP + Recipient Sign-Off Note</option>
              </select>
            </div>

            <div>
              <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                Standard Abuja Delivery Fee (₦)
              </label>
              <div className="relative">
                <Truck className="w-3.5 h-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="number"
                  step="500"
                  min="0"
                  name="abujaDispatchFee"
                  defaultValue={initialSettings.abujaDispatchFee}
                  className="w-full h-11 pl-9 pr-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold"
                />
              </div>
            </div>

            <div>
              <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                Delivery Partner Share of Delivery Fee (%)
              </label>
              <input
                type="number"
                min="10"
                max="100"
                name="deliveryPartnerSplitPercent"
                defaultValue={initialSettings.deliveryPartnerSplitPercent}
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold"
              />
              <p className="text-[11px] text-slate-400 mt-1">
                Decoupled from seller product payouts and buyer-protection holds.
              </p>
            </div>

            <div>
              <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                High-Value Listing Risk Threshold (₦)
              </label>
              <input
                type="number"
                step="50000"
                name="highValueThreshold"
                defaultValue={initialSettings.highValueThreshold}
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold"
              />
            </div>

            <div>
              <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                Minimum Seller Bank Withdrawal (₦)
              </label>
              <input
                type="number"
                step="500"
                min="500"
                name="minWithdrawalAmount"
                defaultValue={initialSettings.minWithdrawalAmount}
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold"
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <Button
            type="submit"
            disabled={saving}
            className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl h-11 px-6 gap-2 cursor-pointer"
          >
            {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>Save Policy Settings</span>
          </Button>
        </div>
      </form>
    </div>
  )
}
