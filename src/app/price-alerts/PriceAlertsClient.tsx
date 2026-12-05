'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  createPriceAlertAction,
  deletePriceAlertAction,
} from '@/app/actions/buyerTools'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Bell,
  Plus,
  Trash2,
  CheckCircle2,
  TrendingDown,
  Package,
  AlertTriangle,
  Loader2,
  ExternalLink,
} from 'lucide-react'

interface AlertItem {
  id: string
  productId: string
  productTitle: string
  targetPrice: number
  initialPrice: number
  currentPrice: number | null
  image: string
  createdAt: string
}

interface ProductOption {
  id: string
  title: string
  price: number
  condition: string
}

export function PriceAlertsClient({
  initialAlerts,
  products,
}: {
  initialAlerts: AlertItem[]
  products: ProductOption[]
}) {
  const router = useRouter()
  const [selectedProductId, setSelectedProductId] = useState(
    products[0]?.id || ''
  )
  const [targetPrice, setTargetPrice] = useState('')
  const [saving, setSaving] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  const selectedProduct = products.find((p) => p.id === selectedProductId)

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    if (!selectedProductId || !targetPrice) return
    setSaving(true)
    setError(null)
    setSuccess(null)

    const res = await createPriceAlertAction({
      productId: selectedProductId,
      targetPrice: Number(targetPrice),
    })

    setSaving(false)
    if (!res.ok) {
      setError(res.error || 'Could not create price alert.')
      return
    }

    setTargetPrice('')
    setSuccess('Price alert saved. We compare it against live catalog prices automatically.')
    router.refresh()
  }

  async function handleDelete(alertId: string) {
    setDeletingId(alertId)
    await deletePriceAlertAction(alertId)
    setDeletingId(null)
    router.refresh()
  }

  const triggeredCount = initialAlerts.filter(
    (a) => a.currentPrice !== null && a.currentPrice <= a.targetPrice
  ).length

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-blue-600 text-white flex items-center justify-center shrink-0">
              <Bell className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
                Price Alerts
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Watch live Abuja hardware prices and spot drops immediately when a seller hits your target.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Badge className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold px-3 py-1">
            {initialAlerts.length} Active Watch{initialAlerts.length === 1 ? '' : 'es'}
          </Badge>
          {triggeredCount > 0 && (
            <Badge className="bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-xs font-bold px-3 py-1">
              {triggeredCount} Target Reached
            </Badge>
          )}
        </div>
      </div>

      {/* Create New Alert Form */}
      <form
        onSubmit={handleCreate}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4"
      >
        <h2 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
          <Plus className="w-4 h-4 text-blue-600" />
          <span>Add a New Price Watch</span>
        </h2>

        {error && (
          <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs font-semibold text-red-700 dark:text-red-300 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {success && (
          <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{success}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 text-xs">
          <div className="md:col-span-6 space-y-1">
            <label className="font-bold text-slate-600 dark:text-slate-300 block">
              Select Catalog Listing
            </label>
            <select
              value={selectedProductId}
              onChange={(e) => setSelectedProductId(e.target.value)}
              className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-medium"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title} — ₦{p.price.toLocaleString()}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3 space-y-1">
            <label className="font-bold text-slate-600 dark:text-slate-300 block">
              Target Price (₦)
            </label>
            <input
              type="number"
              min={1000}
              step={1000}
              required
              value={targetPrice}
              onChange={(e) => setTargetPrice(e.target.value)}
              placeholder={
                selectedProduct
                  ? String(Math.max(1000, Math.round(selectedProduct.price * 0.9)))
                  : '250000'
              }
              className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-bold text-base sm:text-xs"
            />
          </div>

          <div className="md:col-span-3 flex items-end">
            <Button
              type="submit"
              disabled={saving || !selectedProductId || !targetPrice}
              className="w-full h-11 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl gap-1.5 cursor-pointer"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Bell className="w-4 h-4" />
              )}
              <span>Watch Price</span>
            </Button>
          </div>
        </div>
      </form>

      {/* Active Alerts List */}
      {initialAlerts.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-12 text-center space-y-2">
          <TrendingDown className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
          <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
            No active price watches yet
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Pick any listing above and enter your desired target price in Naira.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {initialAlerts.map((alert) => {
            const isTargetMet =
              alert.currentPrice !== null &&
              alert.currentPrice <= alert.targetPrice
            const diff =
              alert.currentPrice !== null
                ? alert.currentPrice - alert.targetPrice
                : null

            return (
              <div
                key={alert.id}
                className={`bg-white dark:bg-slate-900 border rounded-3xl p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                  isTargetMet
                    ? 'border-emerald-400 dark:border-emerald-700'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-14 h-14 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-1.5 flex items-center justify-center shrink-0">
                    {alert.image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={alert.image}
                        alt={alert.productTitle}
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <Package className="w-6 h-6 text-slate-400" />
                    )}
                  </div>

                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/products/${alert.productId}`}
                        className="text-sm font-black text-slate-900 dark:text-white hover:text-blue-600 truncate"
                      >
                        {alert.productTitle}
                      </Link>
                      {isTargetMet ? (
                        <Badge className="bg-emerald-600 text-white text-[10px] font-bold">
                          Target Met
                        </Badge>
                      ) : alert.currentPrice === null ? (
                        <Badge variant="outline" className="text-[10px] font-bold">
                          Listing Unavailable
                        </Badge>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                      <span>
                        Current:{' '}
                        <strong className="text-slate-900 dark:text-white">
                          {alert.currentPrice !== null
                            ? `₦${alert.currentPrice.toLocaleString()}`
                            : 'N/A'}
                        </strong>
                      </span>
                      <span>
                        Your Target:{' '}
                        <strong className="text-blue-600 dark:text-blue-400">
                          ₦{alert.targetPrice.toLocaleString()}
                        </strong>
                      </span>
                      {diff !== null && diff > 0 && (
                        <span>₦{diff.toLocaleString()} above target</span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <Link href={`/products/${alert.productId}`}>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-10 rounded-xl text-xs font-bold gap-1.5 cursor-pointer"
                    >
                      <span>View Listing</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </Button>
                  </Link>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={deletingId === alert.id}
                    onClick={() => handleDelete(alert.id)}
                    aria-label="Remove price alert"
                    className="h-10 w-10 p-0 rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                  >
                    {deletingId === alert.id ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Trash2 className="w-4 h-4" />
                    )}
                  </Button>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
