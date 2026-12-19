import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { getAdminDb } from '@/lib/supabase/admin'
import { Navbar } from '@/components/Navbar'
import { BuyerSidebar } from '@/components/storefront/BuyerSidebar'
import { SaveButton } from '@/components/SaveButton'
import { AddToCartButton } from '@/components/cart/AddToCartButton'
import { getActiveDealPricing } from '@/lib/promotions/dealPricing'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Tag,
  Package,
  MapPin,
  ShieldCheck,
  Clock,
  ArrowRight,
  Layers,
} from 'lucide-react'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Deals & Offers | BenchTech Abuja',
  description:
    'Live seller-scheduled discounts, bundle offers, promo codes, and best-value Abuja hardware.',
}

interface ScheduledPromoCard {
  id: string
  title: string
  promoType: string
  promoCode?: string
  discountType?: string
  discountValue?: number
  bundlePrice?: number
  endsAt?: string
  sellerName: string
  productIds: string[]
}

export default async function DealsPage() {
  const supabase = await createClient()
  const adminDb = getAdminDb()

  const [{ data: authData }, { data: products }, { data: promoRows }] =
    await Promise.all([
      supabase.auth.getUser(),
      supabase
        .from('products')
        .select(
          'id, title, brand, category, condition, price, images, location, seller_id, specs, profiles!products_seller_id_fkey(business_name, district, tech_trust_status)'
        )
        .eq('status', 'published')
        .order('price', { ascending: true })
        .limit(24),
      adminDb
        .from('audit_events')
        .select('id, actor_id, metadata, result, created_at')
        .eq('action', 'seller_scheduled_promotion')
        .neq('result', 'cancelled')
        .order('created_at', { ascending: false })
        .limit(50),
    ])

  const now = new Date()
  const activePromos: ScheduledPromoCard[] = []
  for (const row of promoRows || []) {
    const meta = (row.metadata || {}) as Record<string, unknown>
    const startsAt = meta.startsAt ? new Date(String(meta.startsAt)) : null
    const endsAt = meta.endsAt ? new Date(String(meta.endsAt)) : null
    if (startsAt && now < startsAt) continue
    if (endsAt && now > endsAt) continue
    activePromos.push({
      id: row.id,
      title: String(meta.title || 'Store Promotion'),
      promoType: String(meta.promoType || 'limited_offer'),
      promoCode: meta.promoCode ? String(meta.promoCode) : undefined,
      discountType: meta.discountType ? String(meta.discountType) : undefined,
      discountValue: Number(meta.discountValue || 0),
      bundlePrice: Number(meta.bundlePrice || 0),
      endsAt: meta.endsAt ? String(meta.endsAt) : undefined,
      sellerName: String(meta.sellerName || 'Verified Abuja Store'),
      productIds: Array.isArray(meta.productIds)
        ? (meta.productIds as string[])
        : [],
    })
  }

  const user = authData?.user

  return (
    <div className="min-h-dvh bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      <Navbar />

      <div className="max-w-[1700px] w-full mx-auto flex flex-1">
        {user && <BuyerSidebar />}

        <main className="flex-1 min-w-0 p-3.5 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
          {/* Header Banner (no fake percentages or decorative sparkles) */}
          <div className="bg-slate-900 text-white rounded-3xl p-6 sm:p-8 border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-5">
            <div className="space-y-2 max-w-2xl">
              <Badge className="bg-blue-600/20 text-blue-300 border border-blue-500/30 text-[10px] font-bold uppercase tracking-wider">
                Verified Abuja Offers
              </Badge>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
                Deals, Promo Codes &amp; Best-Value Tech
              </h1>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                Real seller-scheduled discounts, bundle offers, and lowest-priced verified listings across Abuja. Every price shown is a real live listing price — no inflated strikethroughs.
              </p>
            </div>

            <Link href="/products" className="shrink-0">
              <Button className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl h-11 px-5 gap-1.5 cursor-pointer">
                <span>Browse All Categories</span>
                <ArrowRight className="w-4 h-4" />
              </Button>
            </Link>
          </div>

          {/* Active Seller-Scheduled Campaigns & Promo Codes */}
          {activePromos.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-black uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-2">
                <Tag className="w-4 h-4 text-blue-600" />
                <span>Active Store Campaigns &amp; Promo Codes</span>
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {activePromos.map((promo) => (
                  <div
                    key={promo.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3 shadow-2xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Badge className="bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[10px] font-bold uppercase">
                        {promo.promoType === 'bundle'
                          ? 'Bundle Offer'
                          : promo.promoType === 'promo_code'
                          ? 'Promo Code'
                          : 'Limited-Time Offer'}
                      </Badge>
                      {promo.endsAt && (
                        <span className="text-[11px] text-slate-400 flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          Ends {new Date(promo.endsAt).toLocaleDateString('en-NG')}
                        </span>
                      )}
                    </div>
                    <div>
                      <h3 className="text-sm font-black text-slate-900 dark:text-white">
                        {promo.title}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {promo.sellerName}
                      </p>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                      {promo.promoCode ? (
                        <span className="px-3 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 font-mono font-black text-xs text-blue-600 dark:text-blue-400">
                          {promo.promoCode}
                        </span>
                      ) : promo.bundlePrice && promo.bundlePrice > 0 ? (
                        <span className="text-sm font-black text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                          <Layers className="w-3.5 h-3.5" />
                          Bundle: ₦{promo.bundlePrice.toLocaleString()}
                        </span>
                      ) : (
                        <span className="text-sm font-black text-emerald-600 dark:text-emerald-400">
                          {promo.discountType === 'percentage'
                            ? `${promo.discountValue}% Off`
                            : `₦${(promo.discountValue || 0).toLocaleString()} Off`}
                        </span>
                      )}
                      <Link
                        href={
                          promo.productIds[0]
                            ? `/products/${promo.productIds[0]}`
                            : '/products'
                        }
                        className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        Shop Offer &rarr;
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Best-Value Live Listings */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-black uppercase tracking-wider text-slate-900 dark:text-white">
                Best-Value Live Listings in Abuja
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Sorted by lowest verified price
              </span>
            </div>

            {(products || []).length === 0 ? (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-12 text-center space-y-2">
                <Package className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                  No active listings found right now
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-4">
                {[...(products || [])]
                  .sort((a, b) => {
                    const aDeal = getActiveDealPricing(a.price, a.specs as Record<string, unknown> | null)
                    const bDeal = getActiveDealPricing(b.price, b.specs as Record<string, unknown> | null)
                    if (aDeal.hasActiveDeal !== bDeal.hasActiveDeal) {
                      return aDeal.hasActiveDeal ? -1 : 1
                    }
                    if (aDeal.hasActiveDeal && bDeal.hasActiveDeal) {
                      return bDeal.discountPercent - aDeal.discountPercent
                    }
                    return Number(a.price || 0) - Number(b.price || 0)
                  })
                  .map((item) => {
                  const seller = Array.isArray(item.profiles)
                    ? item.profiles[0]
                    : item.profiles
                  const imgUrl = Array.isArray(item.images) ? item.images[0] : null
                  const deal = getActiveDealPricing(
                    item.price,
                    (item.specs || {}) as Record<string, unknown>
                  )
                  return (
                    <div
                      key={item.id}
                      className="relative group bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden flex flex-col justify-between shadow-2xs hover:shadow-md transition"
                    >
                      <SaveButton product={item} />
                      <Link
                        href={`/products/${item.id}`}
                        className="aspect-square bg-slate-50 dark:bg-slate-800/50 p-3 flex items-center justify-center relative overflow-hidden"
                      >
                        <div className="absolute top-2 left-2 flex flex-col items-start gap-1 z-10">
                          {deal.hasActiveDeal && (
                            <Badge className="bg-emerald-600 text-white border-none text-[9px] font-black uppercase">
                              {deal.discountPercent}% OFF
                            </Badge>
                          )}
                          <Badge className="bg-slate-900/80 text-white border-none text-[9px] font-bold capitalize">
                            {item.condition?.replace(/_/g, ' ') || 'Listed'}
                          </Badge>
                        </div>
                        {imgUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={imgUrl}
                            alt={item.title}
                            className="max-h-full max-w-full object-contain group-hover:scale-105 transition"
                          />
                        ) : (
                          <Package className="w-8 h-8 text-slate-400" />
                        )}
                      </Link>

                      <div className="p-3 sm:p-4 flex-1 flex flex-col justify-between gap-2.5">
                        <div className="space-y-1">
                          <Link
                            href={`/products/${item.id}`}
                            className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400 line-clamp-2"
                          >
                            {item.title}
                          </Link>
                          <div className="flex items-center justify-between gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                            <span className="truncate flex items-center gap-0.5">
                              <MapPin className="w-3 h-3 shrink-0" />
                              {seller?.district || item.location || 'Abuja'}
                            </span>
                            {seller?.tech_trust_status === 'verified' && (
                              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                            )}
                          </div>
                          {deal.hasActiveDeal && (
                            <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[10px]">
                              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                                Save ₦{deal.amountSaved.toLocaleString()}
                              </span>
                              {deal.expiresLabel && (
                                <span className="text-slate-400 flex items-center gap-0.5">
                                  <Clock className="w-2.5 h-2.5" />
                                  Ends {deal.expiresLabel}
                                </span>
                              )}
                            </div>
                          )}
                        </div>

                        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <span className="text-sm sm:text-base font-black text-blue-600 dark:text-blue-400 block leading-tight">
                              ₦{Number(item.price || 0).toLocaleString()}
                            </span>
                            {deal.hasActiveDeal && deal.originalPrice && (
                              <span className="text-[11px] text-slate-400 line-through font-semibold">
                                ₦{deal.originalPrice.toLocaleString()}
                              </span>
                            )}
                          </div>
                          <AddToCartButton
                            product={{
                              id: item.id,
                              title: item.title,
                              price: Number(item.price || 0),
                              images: imgUrl ? [imgUrl] : [],
                              seller_id: item.seller_id,
                              condition: item.condition,
                              brand: item.brand,
                              specs: (item.specs || {}) as Record<string, unknown>,
                            }}
                            variant="icon"
                          />
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </section>
        </main>
      </div>
    </div>
  )
}
