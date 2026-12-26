import Link from 'next/link'
import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { computeSellerReputation } from '@/lib/reputation/engine'
import {
  formatGeneralOperatingArea,
  formatLogisticsProviderLabel,
} from '@/lib/reputation/storefrontConstants'
import { Navbar } from '@/components/Navbar'
import { SaveButton } from '@/components/SaveButton'
import { SellerVerificationBadges } from '@/components/storefront/SellerVerificationBadges'
import { SellerReputationBar } from '@/components/reputation/SellerReputationBar'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import {
  MapPin,
  Calendar,
  ArrowLeft,
  Package,
  Truck,
  Tag,
  Clock,
  Star,
  CheckCircle2,
  MessageSquare,
  Store,
} from 'lucide-react'
import type { Metadata } from 'next'

export const dynamic = 'force-dynamic'

function resolveFirstImage(images: unknown): string | null {
  if (!images) return null
  if (Array.isArray(images)) return (images[0] as string) || null
  if (typeof images === 'string') {
    try {
      const parsed = JSON.parse(images)
      if (Array.isArray(parsed)) return (parsed[0] as string) || null
    } catch {
      return images.startsWith('http') ? images : null
    }
  }
  return null
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>
}): Promise<Metadata> {
  const { id } = await params
  const supabase = await createClient()

  const { data: seller } = await supabase
    .from('profiles')
    .select('business_name, full_name, district')
    .eq('id', id)
    .maybeSingle()

  if (!seller) {
    return { title: 'Store Not Found | BenchTech' }
  }

  const storeName = seller.business_name || seller.full_name || 'Vendor Store'
  const location = formatGeneralOperatingArea(seller.district)

  return {
    title: `${storeName} (${location}) | BenchTech`,
    description: `Browse verified hardware listings, seller reputation, delivery arrangements, and reviews for ${storeName} in ${location}.`,
  }
}

export default async function SellerProfilePage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const supabase = await createClient()

  const [{ data: seller }, { data: products }, rep] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', id).maybeSingle(),
    supabase
      .from('products')
      .select('*')
      .eq('seller_id', id)
      .eq('status', 'published')
      .order('created_at', { ascending: false }),
    computeSellerReputation(id),
  ])

  if (!seller) {
    notFound()
  }

  const inventory = products || []
  const storeName = seller.business_name || seller.full_name || 'Vendor'
  const isVerified = seller.tech_trust_status === 'verified'
  const joinedLabel = seller.created_at
    ? new Date(seller.created_at).toLocaleDateString('en-NG', {
        month: 'short',
        year: 'numeric',
      })
    : '2026'

  const sellerAvatar =
    seller.avatar_url ||
    seller.profile_image ||
    seller.logo_url ||
    seller.photo_url ||
    seller.image ||
    null

  const ext = rep.storefrontExtended
  const generalLocation = formatGeneralOperatingArea(ext.generalArea || seller.district)

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors">
      <Navbar />

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 md:py-10 space-y-6 sm:space-y-8">
        {/* Back Link */}
        <div className="flex items-center justify-between gap-2">
          <Link
            href="/sellers"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>All Verified Sellers</span>
          </Link>
          <Link
            href="/products"
            className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
          >
            Browse Full Catalog
          </Link>
        </div>

        {/* Store Profile Header + Trust & Reputation Overview */}
        <Card className="rounded-3xl border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs overflow-hidden">
          <CardContent className="p-5 sm:p-7 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-6">
              <div className="flex items-start gap-4 min-w-0">
                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center font-black text-xl text-blue-600 dark:text-blue-400 overflow-hidden shrink-0 shadow-2xs">
                  {sellerAvatar ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={sellerAvatar}
                      alt={storeName}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    storeName[0]?.toUpperCase() || 'S'
                  )}
                </div>

                <div className="space-y-2 min-w-0">
                  <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900 dark:text-white truncate">
                    {storeName}
                  </h1>

                  {isVerified && (
                    <SellerVerificationBadges seller={seller} showNote />
                  )}

                  {/* General Operating Area ONLY — never exposes exact street/shop address */}
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                    <span className="flex items-center gap-1 font-semibold text-slate-700 dark:text-slate-200">
                      <MapPin className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                      {generalLocation}
                    </span>
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      Joined BenchTech {joinedLabel}
                    </span>
                    <span className="flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      {ext.supportHours}
                    </span>
                  </div>
                </div>
              </div>

              {/* Store Summary Metrics */}
              <div className="flex sm:flex-col items-center sm:items-end justify-between border-t sm:border-t-0 border-slate-100 dark:border-slate-800 pt-4 sm:pt-0 gap-2 shrink-0">
                <div className="text-left sm:text-right">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                    Available Stock
                  </span>
                  <span className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                    {inventory.length} {inventory.length === 1 ? 'Item' : 'Items'}
                  </span>
                </div>

                <Link
                  href="/help"
                  className="inline-flex items-center gap-1.5 text-[11px] font-bold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 px-3 py-1.5 rounded-xl border border-blue-200/70 dark:border-blue-900"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Buyer Protection &amp; Support</span>
                </Link>
              </div>
            </div>

            {/* Visible Seller Reputation Bar & Tier (Section 2.1 & 3.6) */}
            <SellerReputationBar
              score={rep.score}
              tier={rep.tier}
              tierLabel={rep.tierDef.fullLabel}
              completedOrders={rep.completedOrders}
              hasSufficientHistory={rep.hasSufficientHistory}
              averageRating={rep.averageRating}
              verifiedReviewCount={rep.verifiedReviewCount}
              productAccuracyPercent={rep.productAccuracyPercent}
              fulfilmentRatePercent={rep.fulfilmentRatePercent}
            />
          </CardContent>
        </Card>

        {/* Dedicated Seller Information & Delivery Arrangements (Sections 3.1 - 3.6) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs">
          {/* About & Areas of Specialisation */}
          <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4">
            <h2 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Store className="w-4 h-4 text-blue-600" />
              <span>About {storeName}</span>
            </h2>

            <p className="text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
              {seller.bio ||
                `${storeName} operates in ${generalLocation} on BenchTech. All purchases include physical inspection on arrival and 72-hour Buyer Protection.`}
            </p>

            {ext.specialisations.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1">
                  <Tag className="w-3 h-3" /> Areas of Specialisation
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {ext.specialisations.map((spec) => (
                    <Badge
                      key={spec}
                      variant="outline"
                      className="text-[11px] font-bold bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 px-2.5 py-1 rounded-xl"
                    >
                      {spec}
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            {/* Key Performance Stats */}
            <div className="grid grid-cols-3 gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
                <span className="text-[10px] font-bold text-slate-400 block">Product Accuracy</span>
                <span className="text-sm font-black text-slate-900 dark:text-white">
                  {rep.productAccuracyPercent}%
                </span>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
                <span className="text-[10px] font-bold text-slate-400 block">Order Fulfilment</span>
                <span className="text-sm font-black text-slate-900 dark:text-white">
                  {rep.fulfilmentRatePercent}%
                </span>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
                <span className="text-[10px] font-bold text-slate-400 block">Delivery Reliability</span>
                <span className="text-sm font-black text-slate-900 dark:text-white">
                  {rep.deliveryPerformancePercent}%
                </span>
              </div>
            </div>
          </div>

          {/* Delivery Arrangements Card */}
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs space-y-3.5">
            <h2 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Truck className="w-4 h-4 text-blue-600" />
              <span>Delivery Arrangements</span>
            </h2>

            <dl className="space-y-2.5">
              <div>
                <dt className="text-[10px] font-bold uppercase text-slate-400">
                  General Operating Area
                </dt>
                <dd className="font-bold text-slate-900 dark:text-white mt-0.5">
                  {generalLocation}{' '}
                  <span className="font-normal text-[11px] text-slate-400">
                    (General area for convenience)
                  </span>
                </dd>
              </div>
              <div>
                <dt className="text-[10px] font-bold uppercase text-slate-400">
                  Areas Served
                </dt>
                <dd className="text-slate-600 dark:text-slate-300 mt-0.5">
                  {ext.areasServed}
                </dd>
              </div>
              <div>
                <dt className="text-[10px] font-bold uppercase text-slate-400">
                  Logistics &amp; Delivery Options
                </dt>
                <dd className="text-slate-600 dark:text-slate-300 mt-0.5">
                  <strong className="text-slate-900 dark:text-white">
                    {formatLogisticsProviderLabel(ext.logisticsProvider)}
                  </strong>{' '}
                  &mdash; {ext.deliveryOptions}
                </dd>
              </div>
              <div>
                <dt className="text-[10px] font-bold uppercase text-slate-400">
                  Estimated Delivery Timeframe
                </dt>
                <dd className="text-slate-600 dark:text-slate-300 mt-0.5">
                  {ext.estimatedDeliveryTimeframe}
                  <span className="block text-[10px] text-slate-400">
                    Delivery timeframes are realistic estimates and not guaranteed.
                  </span>
                </dd>
              </div>
              <div>
                <dt className="text-[10px] font-bold uppercase text-slate-400">
                  Pickup / Collection &amp; Handover Conditions
                </dt>
                <dd className="text-slate-600 dark:text-slate-300 mt-0.5">
                  <span className="inline-flex items-center gap-1 font-semibold text-slate-900 dark:text-white mr-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                    {ext.pickupAvailable
                      ? 'Verified pickup/collection available'
                      : 'Courier delivery only'}
                  </span>
                  <span className="block mt-0.5">{ext.deliveryConditions}</span>
                </dd>
              </div>
            </dl>
          </div>
        </div>

        {/* Store Inventory Section */}
        <section className="space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200/80 dark:border-slate-800 pb-3">
            <div>
              <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                Store Inventory
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Items currently listed by {storeName}
              </p>
            </div>
            <Badge
              variant="outline"
              className="text-xs font-bold border-slate-200 dark:border-slate-800 px-3 py-1 rounded-xl"
            >
              {inventory.length} active
            </Badge>
          </div>

          {inventory.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
              {inventory.map((item) => {
                const firstImg = resolveFirstImage(item.images)

                return (
                  <div key={item.id} className="relative group">
                    <SaveButton product={item} />
                    <Link href={`/products/${item.id}`}>
                      <Card className="h-full rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-md transition-all flex flex-col justify-between overflow-hidden">
                        <div className="relative w-full aspect-square bg-slate-50 dark:bg-slate-800/40 border-b border-slate-100 dark:border-slate-800 flex items-center justify-center p-3 overflow-hidden">
                          <Badge className="absolute top-2.5 left-2.5 z-10 bg-slate-900/80 text-white border-none text-[9px] font-bold capitalize px-2 py-0.5">
                            {item.condition?.replace(/_/g, ' ') || 'Used'}
                          </Badge>

                          {firstImg ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={firstImg}
                              alt={item.title}
                              loading="lazy"
                              className="max-h-full max-w-full object-contain group-hover:scale-105 transition-transform duration-300"
                            />
                          ) : (
                            <Package className="w-7 h-7 text-slate-300 dark:text-slate-600" />
                          )}
                        </div>

                        <CardContent className="p-3 sm:p-3.5 flex-1 flex flex-col justify-between space-y-2">
                          <div>
                            <h3 className="font-bold text-xs sm:text-sm text-slate-900 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors line-clamp-1">
                              {item.title}
                            </h3>
                            <p className="text-[10px] text-slate-400 uppercase font-semibold mt-0.5 truncate">
                              {item.brand || item.category || 'Hardware'}
                            </p>
                          </div>

                          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                            <span className="text-xs sm:text-sm font-black text-slate-900 dark:text-white">
                              ₦{Number(item.price).toLocaleString()}
                            </span>
                            <span className="text-[10px] font-bold text-blue-600 dark:text-blue-400 group-hover:underline">
                              View
                            </span>
                          </div>
                        </CardContent>
                      </Card>
                    </Link>
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="text-center py-12 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 text-xs text-slate-500">
              No active listings available from this store right now.
            </div>
          )}
        </section>

        {/* Verified Purchase Reviews Section */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Star className="w-4 h-4 text-amber-500 fill-amber-400" />
              <span>Verified Purchase Reviews ({rep.verifiedReviewCount})</span>
            </h2>
            {rep.averageRating !== null && (
              <Badge className="bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-xs font-black">
                {rep.averageRating} / 5.0 Average
              </Badge>
            )}
          </div>

          {rep.verifiedReviews.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-xs">
              {rep.verifiedReviews.slice(0, 6).map((rev) => (
                <div
                  key={rev.orderId}
                  className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 dark:text-white truncate">
                        {rev.buyerName}
                      </p>
                      <p className="text-[10px] text-slate-400 truncate">
                        Verified Purchase &bull; {rev.productTitle}
                      </p>
                    </div>
                    <span className="font-black text-amber-600 dark:text-amber-400 shrink-0">
                      {rev.rating}/5 ★
                    </span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                    {rev.comment}
                  </p>
                  {rev.sellerReply && (
                    <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300">
                      <strong className="text-slate-900 dark:text-white">
                        Store Reply:
                      </strong>{' '}
                      {rev.sellerReply}
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No verified buyer reviews have been submitted for this store yet. Reviews can only be posted after OTP-verified order delivery.
            </p>
          )}
        </section>
      </main>
    </div>
  )
}
