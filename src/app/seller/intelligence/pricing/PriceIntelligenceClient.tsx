'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  saveProductCostModelAction,
  savePriceAlertRuleAction,
  deletePriceAlertRuleAction,
  type SellerProductRecord,
  type ComparableMatchResult,
  type CostModelRecord,
  type PriceAlertRule,
} from '../actions'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Calculator,
  Bell,
  Trash2,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  Sliders,
  Package,
  Lock,
} from 'lucide-react'

interface Props {
  products: SellerProductRecord[]
  comparablesByProduct: Record<string, ComparableMatchResult>
  costModelsMap: Record<string, CostModelRecord>
  priceAlerts: PriceAlertRule[]
  commissionRate: number
  isProMax: boolean
  initialProductId?: string
}

export function PriceIntelligenceClient({
  products,
  comparablesByProduct,
  costModelsMap,
  priceAlerts,
  commissionRate,
  isProMax,
  initialProductId,
}: Props) {
  const router = useRouter()
  const [selectedId, setSelectedId] = useState(
    initialProductId && products.some((p) => p.id === initialProductId)
      ? initialProductId
      : products[0]?.id || ''
  )

  const selectedProduct = products.find((p) => p.id === selectedId) || null
  const comparable = selectedId ? comparablesByProduct[selectedId] : null
  const savedCost = selectedId ? costModelsMap[selectedId] : null

  const [purchaseCost, setPurchaseCost] = useState(savedCost?.purchaseCost ?? 0)
  const [sellerLogistics, setSellerLogistics] = useState(savedCost?.sellerLogistics ?? 0)
  const [packagingCost, setPackagingCost] = useState(savedCost?.packagingCost ?? 0)
  const [adSpend, setAdSpend] = useState(savedCost?.adSpend ?? 0)
  const [otherCost, setOtherCost] = useState(savedCost?.otherCost ?? 0)
  const [minMarginPercent, setMinMarginPercent] = useState(savedCost?.minMarginPercent ?? 15)
  const [proposedDiscountPct, setProposedDiscountPct] = useState(0)

  const [savingCost, setSavingCost] = useState(false)
  const [costMsg, setCostMsg] = useState<string | null>(null)

  // Price Alert Form
  const [alertType, setAlertType] =
    useState<PriceAlertRule['alertType']>('competitor_drop')
  const [thresholdPercent, setThresholdPercent] = useState(5)
  const [minPref, setMinPref] = useState('')
  const [maxPref, setMaxPref] = useState('')
  const [frequency, setFrequency] = useState<PriceAlertRule['frequency']>('daily')
  const [savingAlert, setSavingAlert] = useState(false)

  function handleSelectProduct(nextId: string) {
    setSelectedId(nextId)
    const c = costModelsMap[nextId]
    setPurchaseCost(c?.purchaseCost ?? 0)
    setSellerLogistics(c?.sellerLogistics ?? 0)
    setPackagingCost(c?.packagingCost ?? 0)
    setAdSpend(c?.adSpend ?? 0)
    setOtherCost(c?.otherCost ?? 0)
    setMinMarginPercent(c?.minMarginPercent ?? 15)
    setProposedDiscountPct(0)
    setCostMsg(null)
  }

  // Live variable fee + contribution engine (Spec §2 Upgrades 1 & 4)
  const calcForPrice = useMemo(() => {
    const fixedCosts =
      Number(purchaseCost || 0) +
      Number(sellerLogistics || 0) +
      Number(packagingCost || 0) +
      Number(adSpend || 0) +
      Number(otherCost || 0)
    const feeRate = commissionRate / 100

    return (sellingPrice: number) => {
      const fee = Math.round(sellingPrice * feeRate)
      const totalIncludedCosts = fixedCosts + fee
      const contribution = sellingPrice - totalIncludedCosts
      const grossMarginPct =
        sellingPrice > 0 ? Math.round((contribution / sellingPrice) * 1000) / 10 : 0
      return { fee, totalIncludedCosts, contribution, grossMarginPct }
    }
  }, [purchaseCost, sellerLogistics, packagingCost, adSpend, otherCost, commissionRate])

  const fixedCostsSum =
    Number(purchaseCost || 0) +
    Number(sellerLogistics || 0) +
    Number(packagingCost || 0) +
    Number(adSpend || 0) +
    Number(otherCost || 0)
  const feeRateDecimal = commissionRate / 100
  const breakEvenPrice =
    feeRateDecimal < 1 ? Math.ceil(fixedCostsSum / (1 - feeRateDecimal)) : fixedCostsSum
  const minMarginDecimal = Math.min(0.8, Number(minMarginPercent || 0) / 100)
  const minAcceptablePrice =
    1 - feeRateDecimal - minMarginDecimal > 0.05
      ? Math.ceil(fixedCostsSum / (1 - feeRateDecimal - minMarginDecimal))
      : breakEvenPrice

  const currentPrice = Number(selectedProduct?.price || 0)
  const discountedPrice = Math.round(currentPrice * (1 - proposedDiscountPct / 100))
  const currentStats = calcForPrice(currentPrice)
  const discountedStats = calcForPrice(discountedPrice)

  // Pricing Scenario Simulator (Current + A (-5%), B (-10%), C (+5%), plus Median if available)
  const scenarios = useMemo(() => {
    if (!currentPrice) return []
    const rows = [
      { label: 'Current Price', price: currentPrice },
      { label: 'Scenario A (-5%)', price: Math.round(currentPrice * 0.95) },
      { label: 'Scenario B (-10%)', price: Math.round(currentPrice * 0.9) },
      { label: 'Scenario C (+5%)', price: Math.round(currentPrice * 1.05) },
    ]
    if (comparable?.medianPrice && comparable.medianPrice !== currentPrice) {
      rows.push({ label: 'Match Comparable Median', price: comparable.medianPrice })
    }
    return rows.map((r) => ({
      ...r,
      ...calcForPrice(r.price),
      deltaVsMedian:
        comparable?.medianPrice && comparable.medianPrice > 0
          ? Math.round(((r.price - comparable.medianPrice) / comparable.medianPrice) * 100)
          : null,
    }))
  }, [currentPrice, comparable?.medianPrice, calcForPrice])

  async function handleSaveCostModel(e: React.FormEvent) {
    e.preventDefault()
    if (!selectedProduct) return
    setSavingCost(true)
    setCostMsg(null)
    const res = await saveProductCostModelAction({
      productId: selectedProduct.id,
      purchaseCost,
      sellerLogistics,
      packagingCost,
      adSpend,
      otherCost,
      minMarginPercent,
    })
    setSavingCost(false)
    if (res.error) {
      setCostMsg(`Error: ${res.error}`)
      return
    }
    setCostMsg('Private cost model saved securely to your seller account.')
    router.refresh()
  }

  async function handleAddAlert(e: React.FormEvent) {
    e.preventDefault()
    if (!selectedProduct) return
    setSavingAlert(true)
    await savePriceAlertRuleAction({
      productId: selectedProduct.id,
      productTitle: selectedProduct.title,
      alertType,
      thresholdPercent,
      minPreferredPrice: minPref ? Number(minPref) : null,
      maxPreferredPrice: maxPref ? Number(maxPref) : null,
      frequency,
    })
    setSavingAlert(false)
    router.refresh()
  }

  if (products.length === 0) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-10 text-center space-y-2">
        <Package className="w-8 h-8 text-slate-300 mx-auto" />
        <p className="text-sm font-bold">Publish a listing to start monitoring prices &amp; margins</p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Product Picker */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <span className="text-[10px] font-black uppercase text-slate-400 block">
            Select Listing to Analyse
          </span>
          <p className="text-xs text-slate-500">
            All comparisons strictly match category and hardware condition.
          </p>
        </div>
        <select
          value={selectedId}
          onChange={(e) => handleSelectProduct(e.target.value)}
          className="h-10 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold min-w-[240px] max-w-full"
        >
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title} — ₦{p.price.toLocaleString()} ({(p.condition || 'used').replace(/_/g, ' ')})
            </option>
          ))}
        </select>
      </div>

      {/* 1. Comparable Marketplace Pricing & Competitor Stock Intelligence */}
      {selectedProduct && comparable && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
            <div>
              <h2 className="font-black text-base text-slate-900 dark:text-white">
                Comparable Market Position &amp; Competitor Stock Intelligence
              </h2>
              <p className="text-xs text-slate-500">
                Comparing <strong>{selectedProduct.title}</strong> ({(selectedProduct.condition || 'used').replace(/_/g, ' ')}) against equivalent published BenchTech listings.
              </p>
            </div>
            <Badge
              className={`text-[10px] font-bold uppercase ${
                comparable.position === 'above_median'
                  ? 'bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                  : comparable.position === 'below_median'
                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                  : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {comparable.position.replace(/_/g, ' ')}
            </Badge>
          </div>

          {!comparable.sufficientData ? (
            <div className="p-4 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
              <p>
                <strong>Insufficient comparable listings ({comparable.comparableCount} found):</strong> BenchTech requires at least 2 equivalent listings in the same category and condition before calculating a market position. You can still use the Smart Profit Calculator &amp; Scenario Simulator below.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50">
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Your Price</span>
                <p className="text-base font-black text-blue-600 dark:text-blue-400 mt-1">
                  ₦{selectedProduct.price.toLocaleString()}
                </p>
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50">
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Lowest</span>
                <p className="text-base font-black mt-1">
                  ₦{comparable.lowestPrice?.toLocaleString()}
                </p>
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50">
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Median</span>
                <p className="text-base font-black mt-1">
                  ₦{comparable.medianPrice?.toLocaleString()}
                </p>
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50">
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Highest</span>
                <p className="text-base font-black mt-1">
                  ₦{comparable.highestPrice?.toLocaleString()}
                </p>
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 col-span-2 lg:col-span-1">
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Sample &amp; Delta</span>
                <p className="text-base font-black mt-1">
                  {comparable.deltaFromMedianPercent !== null
                    ? `${comparable.deltaFromMedianPercent > 0 ? '+' : ''}${comparable.deltaFromMedianPercent}%`
                    : '—'}{' '}
                  <span className="text-[11px] font-normal text-slate-400">
                    ({comparable.comparableCount} items)
                  </span>
                </p>
              </div>
            </div>
          )}

          {comparable.outlierDetected && (
            <p className="text-[11px] text-amber-700 dark:text-amber-300 font-semibold">
              Note: An unusual price outlier exists among comparables — inspect individual competitor specs before treating the lowest/highest listing as a benchmark.
            </p>
          )}

          {comparable.competitors.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800 text-[10px] uppercase text-slate-400">
                    <th className="py-2 pr-3">Comparable Listing</th>
                    <th className="py-2 px-3">Condition</th>
                    <th className="py-2 px-3">Price</th>
                    <th className="py-2 px-3">Stock Signal</th>
                    <th className="py-2 pl-3">Data Freshness</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {comparable.competitors.map((c) => (
                    <tr key={c.id}>
                      <td className="py-2.5 pr-3 font-semibold text-slate-900 dark:text-white">
                        {c.title}
                        <span className="block text-[10px] text-slate-400 font-normal">
                          {c.sellerName}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 capitalize text-slate-500">{c.condition}</td>
                      <td className="py-2.5 px-3 font-black">₦{c.price.toLocaleString()}</td>
                      <td className="py-2.5 px-3">
                        <Badge
                          className={`text-[10px] font-bold capitalize ${
                            c.stockSignal === 'in_stock'
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                              : c.stockSignal === 'low_stock'
                              ? 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                              : c.stockSignal === 'out_of_stock'
                              ? 'bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300'
                              : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                        >
                          {c.stockSignal.replace(/_/g, ' ')}
                        </Badge>
                      </td>
                      <td className="py-2.5 pl-3 text-[11px] text-slate-400">
                        {c.updatedAt
                          ? new Date(c.updatedAt).toLocaleDateString('en-NG')
                          : 'Unknown'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* 2. Smart Profit & Margin Calculator + Pricing Scenario Simulator */}
      {selectedProduct && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Private Cost Inputs (6 cols) */}
          <form
            onSubmit={handleSaveCostModel}
            className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 space-y-4 text-xs"
          >
            <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <Calculator className="w-4 h-4 text-blue-600" />
              <div>
                <h2 className="font-black text-sm text-slate-900 dark:text-white">
                  Smart Profit &amp; Margin Calculator (Private)
                </h2>
                <p className="text-[11px] text-slate-400">
                  Stored privately for your store — never visible to buyers. Includes live {commissionRate}% marketplace commission.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="font-bold text-slate-700 dark:text-slate-300 block">
                  Purchase / Supplier Cost (₦)
                </span>
                <input
                  type="number"
                  min={0}
                  value={purchaseCost}
                  onChange={(e) => setPurchaseCost(Number(e.target.value))}
                  className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold"
                />
              </label>

              <label className="space-y-1">
                <span className="font-bold text-slate-700 dark:text-slate-300 block">
                  Seller-Paid Logistics (₦)
                </span>
                <input
                  type="number"
                  min={0}
                  value={sellerLogistics}
                  onChange={(e) => setSellerLogistics(Number(e.target.value))}
                  className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold"
                />
              </label>

              <label className="space-y-1">
                <span className="font-bold text-slate-700 dark:text-slate-300 block">
                  Packaging Cost (₦)
                </span>
                <input
                  type="number"
                  min={0}
                  value={packagingCost}
                  onChange={(e) => setPackagingCost(Number(e.target.value))}
                  className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold"
                />
              </label>

              <label className="space-y-1">
                <span className="font-bold text-slate-700 dark:text-slate-300 block">
                  Attributed Ad Spend (₦)
                </span>
                <input
                  type="number"
                  min={0}
                  value={adSpend}
                  onChange={(e) => setAdSpend(Number(e.target.value))}
                  className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold"
                />
              </label>

              <label className="space-y-1">
                <span className="font-bold text-slate-700 dark:text-slate-300 block">
                  Other Product Costs (₦)
                </span>
                <input
                  type="number"
                  min={0}
                  value={otherCost}
                  onChange={(e) => setOtherCost(Number(e.target.value))}
                  className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold"
                />
              </label>

              <label className="space-y-1">
                <span className="font-bold text-slate-700 dark:text-slate-300 block">
                  Minimum Target Margin (%)
                </span>
                <input
                  type="number"
                  min={0}
                  max={75}
                  value={minMarginPercent}
                  onChange={(e) => setMinMarginPercent(Number(e.target.value))}
                  className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold"
                />
              </label>
            </div>

            {/* Discount Impact Tester */}
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold">Test Proposed Discount: {proposedDiscountPct}%</span>
                <span className="font-mono font-bold text-blue-600 dark:text-blue-400">
                  ₦{discountedPrice.toLocaleString()}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={40}
                value={proposedDiscountPct}
                onChange={(e) => setProposedDiscountPct(Number(e.target.value))}
                className="w-full accent-blue-600"
              />
              <p className="text-[11px] text-slate-500">
                Estimated Contribution after {proposedDiscountPct}% discount:{' '}
                <strong
                  className={
                    discountedStats.contribution >= 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-red-600'
                  }
                >
                  ₦{discountedStats.contribution.toLocaleString()} ({discountedStats.grossMarginPct}%)
                </strong>
              </p>
            </div>

            {/* Key Outputs */}
            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="p-3 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900">
                <span className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-300 block">
                  Estimated Contribution
                </span>
                <p className="text-base font-black text-emerald-800 dark:text-emerald-200">
                  ₦{currentStats.contribution.toLocaleString()} ({currentStats.grossMarginPct}%)
                </p>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <span className="text-[10px] font-bold uppercase text-slate-400 block">
                  Break-Even / Min Price
                </span>
                <p className="text-xs font-black text-slate-900 dark:text-white mt-0.5">
                  BE: ₦{breakEvenPrice.toLocaleString()}
                  <br />
                  Min ({minMarginPercent}%): ₦{minAcceptablePrice.toLocaleString()}
                </p>
              </div>
            </div>

            <p className="text-[10px] text-slate-400 leading-relaxed">
              Formula: Selling Price − (Purchase + Logistics + Packaging + Ads + Other + {commissionRate}% Marketplace Fee = ₦
              {currentStats.fee.toLocaleString()}). Shown as Estimated Contribution (excludes rent, salaries, and tax).
            </p>

            {costMsg && (
              <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" /> {costMsg}
              </p>
            )}

            <Button
              type="submit"
              disabled={savingCost}
              className="w-full h-10 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold gap-1.5 cursor-pointer"
            >
              {savingCost && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Save Private Cost Model</span>
            </Button>
          </form>

          {/* Pricing Scenario Simulator (6 cols — Pro Max Exclusive) */}
          <div className="lg:col-span-6 space-y-5">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 space-y-4 text-xs">
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-purple-600" />
                  <div>
                    <h2 className="font-black text-sm text-slate-900 dark:text-white">
                      Pricing Scenario Simulator
                    </h2>
                    <p className="text-[11px] text-slate-400">
                      Test alternative prices with live {commissionRate}% variable fee recalculation. Does not edit your live price.
                    </p>
                  </div>
                </div>
                <Badge className="bg-purple-600 text-white text-[9px] font-black uppercase shrink-0">
                  Pro Max
                </Badge>
              </div>

              {!isProMax ? (
                <div className="p-5 rounded-2xl bg-purple-50/50 dark:bg-purple-950/20 border border-purple-200/80 dark:border-purple-900/60 space-y-3 text-center">
                  <Lock className="w-5 h-5 text-purple-600 dark:text-purple-400 mx-auto" />
                  <p className="font-black text-xs text-slate-900 dark:text-white">
                    Unlock Multi-Scenario Price Simulation on Seller Pro Max
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Compare market-median, margin-floor, and competitive pricing scenarios side-by-side plus unlimited price movement alerts.
                  </p>
                  <Link href="/seller/subscription" className="inline-block">
                    <Button size="sm" className="bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold rounded-xl h-9 px-4 cursor-pointer">
                      Upgrade to Pro Max &rarr;
                    </Button>
                  </Link>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-100 dark:border-slate-800 text-[10px] uppercase text-slate-400">
                        <th className="py-2 pr-2">Scenario</th>
                        <th className="py-2 px-2">Price</th>
                        <th className="py-2 px-2">Fee ({commissionRate}%)</th>
                        <th className="py-2 px-2">Est. Contribution</th>
                        <th className="py-2 pl-2">vs Median</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {scenarios.map((s) => (
                        <tr key={s.label}>
                          <td className="py-2.5 pr-2 font-bold text-slate-900 dark:text-white">
                            {s.label}
                          </td>
                          <td className="py-2.5 px-2 font-mono font-bold">
                            ₦{s.price.toLocaleString()}
                          </td>
                          <td className="py-2.5 px-2 text-slate-500">
                            ₦{s.fee.toLocaleString()}
                          </td>
                          <td
                            className={`py-2.5 px-2 font-black ${
                              s.contribution >= 0
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-red-600'
                            }`}
                          >
                            ₦{s.contribution.toLocaleString()} ({s.grossMarginPct}%)
                          </td>
                          <td className="py-2.5 pl-2 text-slate-500">
                            {s.deltaVsMedian !== null
                              ? `${s.deltaVsMedian > 0 ? '+' : ''}${s.deltaVsMedian}%`
                              : 'N/A'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* 3. Configurable Price Movement Alerts */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 space-y-4 text-xs">
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <Bell className="w-4 h-4 text-amber-600" />
                  <h2 className="font-black text-sm text-slate-900 dark:text-white">
                    Price Movement Alert Rules ({priceAlerts.length}
                    {!isProMax ? '/5' : ''})
                  </h2>
                </div>
                <span className="text-[10px] font-bold text-slate-400">
                  {isProMax ? 'Unlimited (Pro Max)' : 'Up to 5 on Pro'}
                </span>
              </div>

              <form onSubmit={handleAddAlert} className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <select
                  value={alertType}
                  onChange={(e) =>
                    setAlertType(e.target.value as PriceAlertRule['alertType'])
                  }
                  className="h-9 px-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold"
                >
                  <option value="competitor_drop">Competitor price drop (%)</option>
                  <option value="median_shift">Market median shift (%)</option>
                  <option value="range_breach">Outside preferred price range</option>
                  <option value="outlier_review">Unusual price outlier detected</option>
                </select>

                <select
                  value={frequency}
                  onChange={(e) =>
                    setFrequency(e.target.value as PriceAlertRule['frequency'])
                  }
                  className="h-9 px-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold"
                >
                  <option value="instant">Instant alert</option>
                  <option value="daily">Daily digest</option>
                  <option value="weekly">Weekly digest</option>
                </select>

                {alertType === 'range_breach' ? (
                  <>
                    <input
                      type="number"
                      placeholder="Min preferred ₦"
                      value={minPref}
                      onChange={(e) => setMinPref(e.target.value)}
                      className="h-9 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                    />
                    <input
                      type="number"
                      placeholder="Max preferred ₦"
                      value={maxPref}
                      onChange={(e) => setMaxPref(e.target.value)}
                      className="h-9 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                    />
                  </>
                ) : (
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={thresholdPercent}
                    onChange={(e) => setThresholdPercent(Number(e.target.value))}
                    placeholder="Threshold %"
                    className="h-9 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                )}

                <Button
                  type="submit"
                  disabled={savingAlert}
                  className="h-9 bg-slate-950 dark:bg-blue-600 text-white rounded-xl text-xs font-bold cursor-pointer"
                >
                  {savingAlert ? 'Saving...' : 'Add Alert Rule'}
                </Button>
              </form>

              {priceAlerts.length > 0 && (
                <div className="space-y-2 pt-2">
                  {priceAlerts.map((rule) => (
                    <div
                      key={rule.id}
                      className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="font-bold truncate">{rule.productTitle}</p>
                        <p className="text-[11px] text-slate-500 capitalize">
                          {rule.alertType.replace(/_/g, ' ')} ({rule.thresholdPercent}%) • {rule.frequency}
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-label="Delete alert rule"
                        onClick={async () => {
                          await deletePriceAlertRuleAction(rule.id)
                          router.refresh()
                        }}
                        className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
