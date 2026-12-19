'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { useCartStore } from '@/lib/store/useCartStore'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  MapPin,
  CreditCard,
  ShieldCheck,
  Truck,
  Store,
  ArrowLeft,
  Plus,
  Minus,
  Trash2,
  Package,
  Loader2,
  AlertCircle,
  Lock,
  CheckCircle2,
  Tag,
  X,
} from 'lucide-react'

const ABUJA_DISTRICTS = [
  'Wuse 2',
  'Banex / Wuse',
  'Gwarinpa',
  'Maitama',
  'Garki',
  'Utako',
  'Jabi',
  'Lugbe / Airport Road',
  'Asokoro',
  'Kubwa',
  'Lokogoma',
  'Central Area',
]

interface CheckoutClientProps {
  initialUser: {
    id: string | null
    email: string
    fullName: string
    phone: string
    district: string
    streetAddress: string
  }
  deliveryFeePolicy?: number
  protectionDays?: number
  hasActiveTechPass?: boolean
}

export function CheckoutClient({
  initialUser,
  deliveryFeePolicy = 2500,
  protectionDays = 3,
  hasActiveTechPass = false,
}: CheckoutClientProps) {
  const { items, updateQuantity, removeItem, getSubtotal, getTotalItems } =
    useCartStore()

  const [mounted, setMounted] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [fullName, setFullName] = useState(initialUser.fullName || '')
  const [phone, setPhone] = useState(initialUser.phone || '')
  const [email, setEmail] = useState(initialUser.email || '')
  const [district, setDistrict] = useState(initialUser.district || 'Wuse 2')
  const [deliveryMethod, setDeliveryMethod] = useState<'delivery' | 'pickup'>(
    'delivery'
  )
  const [streetAddress, setStreetAddress] = useState(
    initialUser.streetAddress || ''
  )
  const [buyerNotes, setBuyerNotes] = useState('')

  // Promo code state (supports Seller Promo Codes and active vouchers)
  const [promoInput, setPromoInput] = useState('')
  const [promoLoading, setPromoLoading] = useState(false)
  const [promoError, setPromoError] = useState<string | null>(null)
  const [appliedPromo, setAppliedPromo] = useState<{
    code: string
    discountAmount: number
    label: string
  } | null>(null)

  useEffect(() => {
    setMounted(true)
  }, [])

  if (!mounted) {
    return <div className="min-h-[60vh]" />
  }

  const subtotal = getSubtotal()
  const totalCount = getTotalItems()
  const dispatchFee =
    items.length === 0 || deliveryMethod === 'pickup' || hasActiveTechPass
      ? 0
      : deliveryFeePolicy
  const promoDiscount = appliedPromo
    ? Math.min(subtotal + dispatchFee, appliedPromo.discountAmount)
    : 0
  const grandTotal = Math.max(0, subtotal + dispatchFee - promoDiscount)

  async function handleApplyPromo() {
    const code = promoInput.trim().toUpperCase()
    if (!code) return
    setPromoLoading(true)
    setPromoError(null)
    try {
      const res = await fetch('/api/checkout/validate-promo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code,
          subtotal,
          deliveryFee: dispatchFee,
          items: items.map((i) => ({
            id: i.id,
            seller_id: i.seller_id,
            price: Number(i.price || 0),
            quantity: Number(i.quantity || 1),
          })),
        }),
      })
      const data = await res.json()
      if (!res.ok || !data.valid) {
        setPromoError(data.error || 'Invalid promo code.')
        setAppliedPromo(null)
      } else {
        setAppliedPromo({
          code: data.code || code,
          discountAmount: Number(data.discountAmount || 0),
          label: data.label || 'Promo Applied',
        })
      }
    } catch {
      setPromoError('Could not check promo code.')
    } finally {
      setPromoLoading(false)
    }
  }

  async function handleCheckoutSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (items.length === 0 || loading) return

    setError(null)
    setLoading(true)

    try {
      const res = await fetch('/api/checkout/paystack', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          metadata: {
            purpose: 'marketplace_order',
            buyer_name: fullName.trim(),
            buyer_phone: phone.trim(),
            delivery_area: district,
            delivery_address:
              deliveryMethod === 'pickup'
                ? `In-Store Pickup (${district})`
                : streetAddress.trim(),
            delivery_method: deliveryMethod,
            promo_code: appliedPromo?.code || null,
            buyer_notes: buyerNotes.trim(),
            items: items.map((item) => ({
              id: item.id,
              quantity: Number(item.quantity || 1),
            })),
          },
        }),
      })

      const data = await res.json()
      if (!res.ok || !data.authorization_url) {
        setError(data.message || data.error || 'Could not initialize payment.')
        setLoading(false)
        return
      }

      window.location.href = data.authorization_url
    } catch {
      setError('Network error while connecting to Paystack. Please try again.')
      setLoading(false)
    }
  }

  return (
    <main className="max-w-6xl w-full mx-auto px-3.5 sm:px-6 py-5 sm:py-10 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <Link
          href="/feed"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-400 transition py-1"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Continue Shopping</span>
        </Link>

        <Badge className="bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[10px] font-bold">
          <ShieldCheck className="w-3.5 h-3.5 mr-1 shrink-0" />
          Protected Payment &amp; {protectionDays === 3 ? '72-Hour' : `${protectionDays}-Day`} Inspection Hold
        </Badge>
      </div>

      {items.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-12 text-center space-y-3 max-w-lg mx-auto">
          <Package className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
          <h1 className="text-base font-black text-slate-900 dark:text-white">
            Your checkout cart is empty
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Add electronics or hardware from our catalog to proceed with checkout.
          </p>
          <Link href="/products" className="inline-block pt-2">
            <Button className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl h-10 px-5 cursor-pointer">
              Explore Catalog
            </Button>
          </Link>
        </div>
      ) : (
        <form
          onSubmit={handleCheckoutSubmit}
          className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
        >
          <div className="lg:col-span-7 space-y-6">
            {/* 1. Cart Items */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-4 sm:p-6 shadow-xs space-y-4">
              <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
                <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                  1. Review Hardware Items ({totalCount}{' '}
                  {totalCount === 1 ? 'Unit' : 'Units'})
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Prices and stock are re-verified server-side before Paystack checkout
                </p>
              </div>

              <div className="space-y-3">
                {items.map((item) => {
                  const unitPrice = Number(item.price || 0)
                  const lineTotal = unitPrice * item.quantity

                  return (
                    <div
                      key={item.id}
                      className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <Link
                          href={`/products/${item.id}`}
                          className="w-16 h-16 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-1.5 flex items-center justify-center shrink-0 overflow-hidden"
                        >
                          {item.image ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={item.image}
                              alt={item.title}
                              className="w-full h-full object-contain"
                            />
                          ) : (
                            <Package className="w-6 h-6 text-slate-400" />
                          )}
                        </Link>

                        <div className="min-w-0 space-y-1">
                          <Link
                            href={`/products/${item.id}`}
                            className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400 line-clamp-1"
                          >
                            {item.title}
                          </Link>
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                            <span className="capitalize font-semibold text-blue-600 dark:text-blue-400">
                              {item.condition?.replace(/_/g, ' ') || 'Verified'}
                            </span>
                            <span>•</span>
                            <span>₦{unitPrice.toLocaleString()} each</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-2.5 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-200/60 dark:border-slate-700/60 shrink-0">
                        <div className="inline-flex items-center gap-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-1">
                          <button
                            type="button"
                            aria-label={`Decrease quantity for ${item.title}`}
                            onClick={() =>
                              updateQuantity(item.id, item.quantity - 1)
                            }
                            className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="text-xs font-black text-slate-900 dark:text-white min-w-7 text-center">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            aria-label={`Increase quantity for ${item.title}`}
                            onClick={() =>
                              updateQuantity(item.id, Math.min(10, item.quantity + 1))
                            }
                            className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <span className="text-xs sm:text-sm font-black text-slate-900 dark:text-white min-w-[85px] text-right">
                          ₦{lineTotal.toLocaleString()}
                        </span>

                        <button
                          type="button"
                          onClick={() => removeItem(item.id)}
                          aria-label={`Remove ${item.title}`}
                          className="w-9 h-9 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 flex items-center justify-center transition cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* 2. Delivery & Contact Information */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-4 sm:p-6 shadow-xs space-y-5">
              <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
                <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>2. Abuja Delivery &amp; Contact Information</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Used for courier coordination and your private 6-digit handover OTP.
                </p>
              </div>

              {error && (
                <div className="p-3.5 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs font-semibold text-red-700 dark:text-red-300 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
                  <span>{error}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setDeliveryMethod('delivery')}
                  className={`p-3.5 rounded-2xl border text-left transition flex items-start gap-3 cursor-pointer ${
                    deliveryMethod === 'delivery'
                      ? 'border-2 border-blue-600 bg-blue-50/40 dark:bg-blue-950/40'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40'
                  }`}
                >
                  <Truck className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                  <div className="text-xs">
                    <span className="font-black text-slate-900 dark:text-white block">
                      Direct Abuja Dispatch (
                      {hasActiveTechPass
                        ? 'Free with TechPass'
                        : `₦${deliveryFeePolicy.toLocaleString()}`}
                      )
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      Courier delivery to your address with physical inspection.
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setDeliveryMethod('pickup')}
                  className={`p-3.5 rounded-2xl border text-left transition flex items-start gap-3 cursor-pointer ${
                    deliveryMethod === 'pickup'
                      ? 'border-2 border-blue-600 bg-blue-50/40 dark:bg-blue-950/40'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40'
                  }`}
                >
                  <Store className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <div className="text-xs">
                    <span className="font-black text-slate-900 dark:text-white block">
                      In-Store Plaza Pickup (Free)
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      Inspect and collect directly at the seller&apos;s Abuja store.
                    </span>
                  </div>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Recipient Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Your full name"
                    className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-medium text-base sm:text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Active Phone Number
                  </label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="080 1234 5678"
                    className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-medium text-base sm:text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Email Address (For Order Receipt)
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-medium text-base sm:text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Abuja District
                  </label>
                  <select
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-bold text-base sm:text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {ABUJA_DISTRICTS.map((d) => (
                      <option
                        key={d}
                        value={d}
                        className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                      >
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {deliveryMethod === 'delivery' && (
                <div className="text-xs">
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Street Address / Landmark in Abuja
                  </label>
                  <input
                    type="text"
                    required
                    value={streetAddress}
                    onChange={(e) => setStreetAddress(e.target.value)}
                    placeholder="House number, estate, street name, nearest landmark"
                    className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-medium text-base sm:text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              )}

              <div className="text-xs">
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Delivery / Inspection Notes (Optional)
                </label>
                <textarea
                  rows={2}
                  value={buyerNotes}
                  onChange={(e) => setBuyerNotes(e.target.value)}
                  placeholder="Preferred time window or gate instructions..."
                  className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-medium text-base sm:text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
          </div>

          {/* Right Column: Order Summary & Promo Code */}
          <div className="lg:col-span-5 space-y-4 lg:sticky lg:top-20">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs space-y-5">
              <h2 className="text-base font-black text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-3">
                Order Summary
              </h2>

              <div className="space-y-2.5 text-xs">
                {items.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-start justify-between gap-3 text-slate-600 dark:text-slate-300"
                  >
                    <span className="font-medium line-clamp-1">
                      {item.title}{' '}
                      <strong className="text-slate-900 dark:text-white">
                        × {item.quantity}
                      </strong>
                    </span>
                    <span className="font-bold text-slate-900 dark:text-white shrink-0">
                      ₦{(Number(item.price || 0) * item.quantity).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>

              {/* Promo / Voucher Input */}
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-blue-600" />
                  <span>Promo Code or Daily Reward Voucher</span>
                </label>

                {appliedPromo ? (
                  <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <span className="font-mono font-black text-emerald-700 dark:text-emerald-300">
                        {appliedPromo.code}
                      </span>
                      <span className="block text-[11px] text-emerald-600 dark:text-emerald-400 truncate">
                        {appliedPromo.label} (-₦
                        {appliedPromo.discountAmount.toLocaleString()})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setAppliedPromo(null)
                        setPromoInput('')
                      }}
                      aria-label="Remove promo code"
                      className="p-1.5 rounded-lg text-emerald-700 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={promoInput}
                      onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                      placeholder="Enter promo code..."
                      className="flex-1 h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold uppercase text-slate-900 dark:text-white"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      disabled={promoLoading || !promoInput.trim()}
                      onClick={handleApplyPromo}
                      className="h-10 px-4 rounded-xl text-xs font-bold cursor-pointer"
                    >
                      {promoLoading ? 'Checking...' : 'Apply'}
                    </Button>
                  </div>
                )}

                {promoError && (
                  <p className="text-[11px] font-semibold text-red-600 dark:text-red-400">
                    {promoError}
                  </p>
                )}
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs">
                <div className="flex justify-between text-slate-500 dark:text-slate-400">
                  <span>Hardware Subtotal ({totalCount} items)</span>
                  <span className="font-bold text-slate-900 dark:text-white">
                    ₦{subtotal.toLocaleString()}
                  </span>
                </div>
                <div className="flex justify-between text-slate-500 dark:text-slate-400">
                  <span>
                    {deliveryMethod === 'delivery'
                      ? hasActiveTechPass
                        ? 'Abuja Dispatch (TechPass)'
                        : 'Abuja Courier Dispatch'
                      : 'Store Pickup'}
                  </span>
                  <span className="font-bold text-slate-900 dark:text-white">
                    {dispatchFee === 0
                      ? 'Free'
                      : `₦${dispatchFee.toLocaleString()}`}
                  </span>
                </div>
                {promoDiscount > 0 && (
                  <div className="flex justify-between text-emerald-600 dark:text-emerald-400 font-bold">
                    <span>Promo Discount</span>
                    <span>-₦{promoDiscount.toLocaleString()}</span>
                  </div>
                )}
                <div className="flex justify-between text-slate-500 dark:text-slate-400">
                  <span>{protectionDays === 3 ? '72-Hour' : `${protectionDays}-Day`} Buyer Protection Hold</span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400">
                    Included
                  </span>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <span className="text-sm font-black text-slate-900 dark:text-white">
                  Total Payable
                </span>
                <span className="text-xl font-black text-blue-600 dark:text-blue-400">
                  ₦{grandTotal.toLocaleString()}
                </span>
              </div>

              <Button
                type="submit"
                disabled={loading}
                className="w-full h-12 bg-blue-600 hover:bg-blue-700 text-white font-black text-xs sm:text-sm rounded-xl gap-2 shadow-md shadow-blue-600/20 cursor-pointer"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Connecting to Paystack...</span>
                  </>
                ) : (
                  <>
                    <CreditCard className="w-4 h-4" />
                    <span>Pay ₦{grandTotal.toLocaleString()} with Paystack</span>
                  </>
                )}
              </Button>

              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800 space-y-2 text-[11px] text-slate-600 dark:text-slate-300">
                <p className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>How Your Payment is Protected</span>
                </p>
                <div className="space-y-1">
                  <p className="flex items-start gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-0.5" />
                    <span>
                      Payments are held under Buyer Protection until verified delivery and the {protectionDays === 3 ? '72-hour' : `${protectionDays}-day`} inspection window completes.
                    </span>
                  </p>
                  <p className="flex items-start gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-0.5" />
                    <span>
                      Share your private 6-digit Handover OTP only after inspecting the hardware.
                    </span>
                  </p>
                </div>
              </div>
            </div>
          </div>
        </form>
      )}
    </main>
  )
}
