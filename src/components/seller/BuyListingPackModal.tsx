'use client'

import { useState } from 'react'
import { usePathname } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Layers, Loader2, X, Check } from 'lucide-react'

const PACK_SIZES = [5, 10, 20, 50]

interface BuyListingPackModalProps {
  unitFeeNaira: number
  userEmail?: string
  buttonLabel?: string
  buttonVariant?: 'default' | 'outline'
}

export function BuyListingPackModal({
  unitFeeNaira,
  userEmail,
  buttonLabel = 'Buy Listing Pack',
  buttonVariant = 'outline',
}: BuyListingPackModalProps) {
  const pathname = usePathname()
  const [isOpen, setIsOpen] = useState(false)
  const [selectedPack, setSelectedPack] = useState<number>(10)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const totalNaira = selectedPack * unitFeeNaira

  async function handleCheckout() {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/checkout/paystack', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: userEmail || undefined,
          callbackPath: pathname || '/seller/wallet',
          metadata: {
            purpose: 'listing_credit_pack',
            credits: selectedPack,
          },
        }),
      })

      const data = await res.json()
      if (res.ok && data.authorization_url) {
        window.location.href = data.authorization_url
      } else {
        setError(data.error || data.message || 'Unable to start Paystack checkout.')
        setLoading(false)
      }
    } catch {
      setError('Network error while connecting to Paystack.')
      setLoading(false)
    }
  }

  return (
    <>
      <Button
        type="button"
        size="sm"
        variant={buttonVariant}
        onClick={() => setIsOpen(true)}
        className={`text-xs font-bold h-10 px-4 rounded-xl gap-1.5 cursor-pointer ${
          buttonVariant === 'outline'
            ? 'border-slate-200 dark:border-slate-700'
            : 'bg-emerald-600 hover:bg-emerald-700 text-white'
        }`}
      >
        <Layers className="w-4 h-4" />
        <span>{buttonLabel}</span>
      </Button>

      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs animate-in fade-in"
            onClick={() => setIsOpen(false)}
          />

          <div className="relative w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-2xl z-10 space-y-5 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400">
                  <Layers className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-sm text-slate-900 dark:text-white">
                    Buy Prepaid Listing Credits
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    ₦{unitFeeNaira.toLocaleString()} per listing • Never expires
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs font-semibold text-red-700 dark:text-red-300">
                {error}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              {PACK_SIZES.map((pack) => {
                const active = selectedPack === pack
                return (
                  <button
                    key={pack}
                    type="button"
                    onClick={() => setSelectedPack(pack)}
                    className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
                      active
                        ? 'border-2 border-blue-600 bg-blue-50/50 dark:bg-blue-950/40'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-black text-slate-900 dark:text-white">
                        {pack} Listings
                      </span>
                      {active && <Check className="w-4 h-4 text-blue-600" />}
                    </div>
                    <p className="text-xs font-bold text-blue-600 dark:text-blue-400 mt-1">
                      ₦{(pack * unitFeeNaira).toLocaleString()}
                    </p>
                  </button>
                )
              })}
            </div>

            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              Listing credits are added instantly upon Paystack verification and used automatically before your Seller Wallet balance is touched.
            </p>

            <Button
              type="button"
              onClick={handleCheckout}
              disabled={loading}
              className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs h-11 rounded-xl gap-2 cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Connecting to Paystack...</span>
                </>
              ) : (
                <span>
                  Pay ₦{totalNaira.toLocaleString()} for {selectedPack} Listing Credits &rarr;
                </span>
              )}
            </Button>
          </div>
        </div>
      )}
    </>
  )
}
