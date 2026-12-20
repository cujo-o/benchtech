import Link from 'next/link'
import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { Navbar } from '@/components/Navbar'
import { BuyerSidebar } from '@/components/storefront/BuyerSidebar'
import { ProductImageGallery } from '@/components/storefront/ProductImageGallery'
import { SellerVerificationBadges } from '@/components/storefront/SellerVerificationBadges'
import { ProductViewTracker } from '@/components/products/ProductViewTracker'
import { BuyingRequestModal } from '@/components/products/BuyingRequestModal'
import { ReportListingButton } from '@/components/products/ReportListingButton'
import { AddToCartButton } from '@/components/cart/AddToCartButton'
import { CompareButton } from '@/components/CompareButton'
import { CompareDrawer } from '@/components/CompareDrawer'
import { ShareButton } from '@/components/storefront/ShareButton'
import { formatSpecLabel } from '@/lib/specs/categorySpecs'
import { getActiveDealPricing } from '@/lib/promotions/dealPricing'
import { computeSellerReputation } from '@/lib/reputation/engine'
import { formatGeneralOperatingArea } from '@/lib/reputation/storefrontConstants'
import { SellerReputationBar } from '@/components/reputation/SellerReputationBar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  ShieldCheck,
  MapPin,
  ArrowLeft,
  ArrowRight,
  Store,
  Lock,
  Truck,
  Cpu,
  CheckCircle2,
  LogIn,
  Package,
  Clock,
} from 'lucide-react'
import type { Metadata } from 'next'

export const dynamic = 'force-dynamic'

function parseImagesList(images: any): string[] {
  if (!images) return []
  if (Array.isArray(images)) return images.filter(Boolean)
  if (typeof images === 'string') {
    try {
      const parsed = JSON.parse(images)
      if (Array.isArray(parsed)) return parsed.filter(Boolean)
    } catch {
      return images.startsWith('http') ? [images] : []
    }
  }
  return []
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>
}): Promise<Metadata> {
  const { id } = await params
  const supabase = await createClient()
  const { data: product } = await supabase
    .from('products')
    .select('title, price, condition, brand')
    .eq('id', id)
    .maybeSingle()

  if (!product) {
    return { title: 'Product Not Found | BenchTech' }
  }

  return {
    title: `${product.title} — ₦${Number(product.price).toLocaleString()} | BenchTech Abuja`,
    description: `Buy ${product.title} (${
      product.condition?.replace(/_/g, ' ') || 'Listed'
    }) in Abuja with 72-hour post-delivery buyer inspection protection.`,
  }
}

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const supabase = await createClient()

  const [
    {
      data: { user },
    },
    { data: product },
    { data: candidateListings },
  ] = await Promise.all([
    supabase.auth.getUser(),
    supabase
      .from('products')
      .select(
        '*, profiles!products_seller_id_fkey(id, business_name, full_name, district, tech_trust_status, verification_state, seller_type, bank_verified, cac_number, phone, bio)'
      )
      .eq('id', id)
      .maybeSingle(),
    supabase
      .from('products')
      .select(
        'id, title, price, condition, brand, category, images, seller_id, location, is_featured, created_at, profiles!products_seller_id_fkey(id, business_name, full_name, district, tech_trust_status)'
      )
      .eq('status', 'published')
      .neq('id', id)
      .order('is_featured', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(40),
  ])

  if (!product) {
    notFound()
  }

  // Only published listings are publicly visible (owner can preview their own listing)
  if (product.status !== 'published' && product.seller_id !== user?.id) {
    notFound()
  }

  const basePrice = Number(product.price || 0)
  const productCategory = String(product.category || '').toLowerCase()
  const productBrand = String(product.brand || '').toLowerCase()
  const otherPublished = candidateListings || []

  const recommendedProducts = [...otherPublished]
    .sort((a, b) => {
      const aSameCat = String(a.category || '').toLowerCase() === productCategory && productCategory ? 1 : 0
      const bSameCat = String(b.category || '').toLowerCase() === productCategory && productCategory ? 1 : 0
      if (bSameCat !== aSameCat) return bSameCat - aSameCat

      const aSameBrand = String(a.brand || '').toLowerCase() === productBrand && productBrand ? 1 : 0
      const bSameBrand = String(b.brand || '').toLowerCase() === productBrand && productBrand ? 1 : 0
      if (bSameBrand !== aSameBrand) return bSameBrand - aSameBrand

      const aFeat = a.is_featured ? 1 : 0
      const bFeat = b.is_featured ? 1 : 0
      if (bFeat !== aFeat) return bFeat - aFeat

      const aDist = Math.abs(Number(a.price || 0) - basePrice)
      const bDist = Math.abs(Number(b.price || 0) - basePrice)
      return aDist - bDist
    })
    .slice(0, 8)

  const hasSameCategoryMatch = recommendedProducts.some(
    (p) => productCategory && String(p.category || '').toLowerCase() === productCategory
  )

  const moreFromSeller = otherPublished
    .filter((p) => p.seller_id === product.seller_id)
    .slice(0, 4)

  const images = parseImagesList(product.images)
  const sellerProfile = Array.isArray(product.profiles)
    ? product.profiles[0]
    : product.profiles
  const sellerName =
    sellerProfile?.business_name || sellerProfile?.full_name || 'Abuja Store'
  const isVerifiedSeller = sellerProfile?.tech_trust_status === 'verified'
  const district = sellerProfile?.district || product.location || 'Abuja'
  const sellerRep = product.seller_id
    ? await computeSellerReputation(product.seller_id).catch(() => null)
    : null
  const generalOperatingArea = formatGeneralOperatingArea(
    sellerRep?.storefrontExtended.generalArea || district
  )

  const specEntries = Object.entries(product.specs || {}).filter(
    ([key, val]) =>
      val &&
      typeof val === 'string' &&
      ![
        'ownership_proof_url',
        'serial_number',
        'product_verification',
        'description',
        'stock_quantity',
        'spec_source',
        'ownership_declared',
        'original_price',
        'promo_expires_at',
        'promo_note',
        'last_stock_change_at',
        'last_stock_change_source',
      ].includes(key)
  )
  const deal = getActiveDealPricing(
    product.price,
    (product.specs || {}) as Record<string, unknown>
  )
  const hasOwnershipProof =
    product.specs?.product_verification === 'evidence_submitted'
  const stockCount = Math.max(
    1,
    Number(product.stock_quantity ?? product.specs?.stock_quantity ?? 1)
  )
  const productDescription = String(
    product.description ||
      product.specs?.description ||
      product.specs?.primary_spec ||
      'Verified hardware available for physical inspection and delivery in Abuja.'
  )

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      <Navbar />
      <ProductViewTracker productId={product.id} />
      <CompareDrawer />

      <div className="max-w-[1700px] w-full mx-auto flex flex-1">
        {/* Only render BuyerSidebar for signed-in users */}
        {user && <BuyerSidebar />}

        <main className="flex-1 min-w-0 px-3 py-3 sm:p-6 lg:p-8 pb-20 sm:pb-14 max-w-6xl mx-auto space-y-4 sm:space-y-6">
          {/* Back Link: Routes guests back to Landing Page (/), signed-in users back to Feed/Catalog */}
          <div>
            <Link
              href={user ? '/feed' : '/'}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-400 transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{user ? 'Back to Marketplace' : 'Back to Home'}</span>
            </Link>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 sm:gap-6 lg:gap-8 items-start">
            {/* Left 6 Cols: Image Gallery */}
            <div className="lg:col-span-6">
              <ProductImageGallery images={images} title={product.title} />
            </div>

            {/* Right 6 Cols: Pricing, Actions, Specs & Seller Card */}
            <div className="lg:col-span-6 space-y-3.5 sm:space-y-5">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-3xl p-3.5 sm:p-6 shadow-xs space-y-3.5 sm:space-y-5">
                <div className="space-y-1.5 sm:space-y-2">
                  <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                    <Badge className="bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300 border border-blue-200 dark:border-blue-800 text-[10px] font-bold uppercase px-2 py-0.5">
                      {product.brand || product.category || 'Hardware'}
                    </Badge>
                    <Badge
                      variant="outline"
                      className="text-[10px] font-bold capitalize px-2 py-0.5"
                    >
                      {product.condition?.replace(/_/g, ' ') || 'Used'}
                    </Badge>
                    {product.specs?.serial_masked && (
                      <Badge className="bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[10px] font-mono font-bold px-2 py-0.5">
                        SN: {product.specs.serial_masked}
                      </Badge>
                    )}
                  </div>

                  <h1 className="text-base sm:text-2xl font-black tracking-tight text-slate-900 dark:text-white leading-snug">
                    {product.title}
                  </h1>

                  <div className="space-y-1 pt-0.5">
                    <div className="flex flex-wrap items-baseline gap-2 sm:gap-3">
                      <span className="text-xl sm:text-3xl font-black text-blue-600 dark:text-blue-400">
                        ₦{Number(product.price || 0).toLocaleString()}
                      </span>
                      {deal.hasActiveDeal && deal.originalPrice && (
                        <span className="text-sm sm:text-lg font-bold text-slate-400 line-through">
                          ₦{deal.originalPrice.toLocaleString()}
                        </span>
                      )}
                      {deal.hasActiveDeal && (
                        <Badge className="bg-emerald-600 text-white border-none text-[10px] font-black uppercase">
                          {deal.discountPercent}% OFF &bull; Save ₦{deal.amountSaved.toLocaleString()}
                        </Badge>
                      )}
                      <span className="text-[11px] sm:text-xs text-slate-400 font-semibold">
                        &bull; {stockCount} in stock
                      </span>
                    </div>
                    {deal.hasActiveDeal && deal.expiresLabel && (
                      <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        <span>Promotional price ends {deal.expiresLabel}</span>
                      </p>
                    )}
                  </div>
                </div>

                {/* Action Buttons: Main Add to Cart on top, smaller Request / Compare / Share below */}
                {user ? (
                  <div className="space-y-2 sm:space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <AddToCartButton product={product} variant="primary" />

                    <div className="grid grid-cols-3 gap-2">
                      <div className="min-w-0">
                        <BuyingRequestModal
                          product={{
                            id: product.id,
                            title: product.title,
                            price: Number(product.price || 0),
                            seller_id: product.seller_id,
                            location: district,
                          }}
                          variant="compact"
                        />
                      </div>

                      <div className="min-w-0 flex [&>*]:w-full [&>*]:h-9 sm:[&>*]:h-10 [&>*]:px-2 [&>*]:text-[11px] sm:[&>*]:text-xs [&>*]:rounded-xl">
                        <CompareButton
                          product={{
                            id: product.id,
                            title: product.title,
                            brand: product.brand || '',
                            model: product.model || '',
                            price: Number(product.price || 0),
                            condition: product.condition || 'used',
                            category: product.category || 'hardware',
                            images,
                            specs: product.specs || {},
                          }}
                        />
                      </div>

                      <div className="min-w-0 flex [&>*]:w-full">
                        <ShareButton
                          title={product.title}
                          className="w-full h-9 sm:h-10 px-2 text-[11px] sm:text-xs rounded-xl justify-center"
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="p-3 sm:p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 space-y-2.5">
                    <p className="text-xs text-slate-600 dark:text-slate-300 font-medium">
                      Sign in to add this item to cart, request inspection, or compare specs.
                    </p>
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/login?next=/products/${product.id}`}
                        className="flex-1"
                      >
                        <Button className="w-full h-9 sm:h-10 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl gap-1.5 cursor-pointer">
                          <LogIn className="w-3.5 h-3.5" />
                          <span>Sign In to Buy</span>
                        </Button>
                      </Link>
                      <Link
                        href={`/register?next=/products/${product.id}`}
                        className="flex-1"
                      >
                        <Button
                          variant="outline"
                          className="w-full h-9 sm:h-10 text-xs font-bold rounded-xl border-slate-200 dark:border-slate-700 cursor-pointer"
                        >
                          Create Account
                        </Button>
                      </Link>
                    </div>
                  </div>
                )}

                {/* Protection Highlights */}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-300">
                  <div className="flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>72h Buyer Protection</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Truck className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                    <span>Abuja Courier Dispatch</span>
                  </div>
                </div>
              </div>

              {/* Seller Information Card */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-3xl p-3.5 sm:p-5 shadow-xs space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
                    <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-blue-600 text-white font-black text-xs sm:text-sm flex items-center justify-center shrink-0">
                      {sellerName[0]?.toUpperCase() || 'S'}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-black text-xs sm:text-sm text-slate-900 dark:text-white truncate">
                          {sellerName}
                        </span>
                        {isVerifiedSeller && (
                          <ShieldCheck className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        )}
                      </div>
                      <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-0.5">
                        <MapPin className="w-3 h-3 shrink-0" />
                        <span className="truncate">{generalOperatingArea}</span>
                      </p>
                    </div>
                  </div>

                  <Link href={`/sellers/${product.seller_id}`} className="shrink-0">
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-[11px] sm:text-xs font-bold rounded-xl h-8 sm:h-9 px-2.5 sm:px-3.5 border-slate-200 dark:border-slate-700 gap-1.5 cursor-pointer"
                    >
                      <Store className="w-3.5 h-3.5" />
                      <span>Visit Store</span>
                    </Button>
                  </Link>
                </div>

                {sellerRep && (
                  <SellerReputationBar
                    score={sellerRep.score}
                    tier={sellerRep.tier}
                    tierLabel={sellerRep.tierDef.fullLabel}
                    completedOrders={sellerRep.completedOrders}
                    hasSufficientHistory={sellerRep.hasSufficientHistory}
                    averageRating={sellerRep.averageRating}
                    verifiedReviewCount={sellerRep.verifiedReviewCount}
                    compact
                  />
                )}

                {(isVerifiedSeller || hasOwnershipProof) && (
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                    <SellerVerificationBadges
                      seller={sellerProfile}
                      hasOwnershipProof={hasOwnershipProof}
                      showNote
                    />
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Hardware Specifications & Description Section */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 sm:gap-6">
            <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-3xl p-3.5 sm:p-6 shadow-xs space-y-3 sm:space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xs sm:text-sm font-black uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-1.5 sm:gap-2">
                  <Cpu className="w-4 h-4 text-blue-600" />
                  <span>Technical Specifications</span>
                </h2>
                <Badge
                  variant="outline"
                  className="text-[10px] font-bold text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700"
                >
                  Seller-Reported Specifications
                </Badge>
              </div>

              {specEntries.length > 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-3 text-xs">
                  {specEntries.map(([key, value]) => (
                    <div
                      key={key}
                      className="p-2.5 sm:p-3 rounded-xl sm:rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800"
                    >
                      <span className="text-[9px] sm:text-[10px] font-bold uppercase text-slate-400 block truncate">
                        {formatSpecLabel(key)}
                      </span>
                      <span className="text-xs font-bold text-slate-900 dark:text-white block mt-0.5 break-words">
                        {String(value)}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400">
                  No structured specifications listed by seller. Inspect physical specifications upon handover.
                </p>
              )}
            </div>

            <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-3xl p-3.5 sm:p-6 shadow-xs space-y-2.5 sm:space-y-3">
              <h2 className="text-xs sm:text-sm font-black uppercase tracking-wider text-slate-900 dark:text-white">
                Condition &amp; Seller Notes
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                {productDescription}
              </p>
              <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 space-y-1.5 text-[11px] text-slate-500">
                <p className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Inspect hardware before sharing handover OTP</span>
                </p>
                <p className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>72-hour post-delivery buyer protection</span>
                </p>
              </div>
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex justify-end">
                <ReportListingButton
                  productId={product.id}
                  productTitle={product.title}
                  isAuthenticated={Boolean(user)}
                />
              </div>
            </div>
          </div>

          {/* Related & Recommended Products */}
          {recommendedProducts.length > 0 && (
            <section className="space-y-3 pt-3 sm:pt-4 border-t border-slate-200/80 dark:border-slate-800">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-sm sm:text-base font-black tracking-tight text-slate-900 dark:text-white">
                  {hasSameCategoryMatch ? 'Related Products' : 'Recommended Products'}
                </h2>
                <Link
                  href={
                    product.category
                      ? `/products?category=${encodeURIComponent(product.category)}`
                      : '/products'
                  }
                  className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline"
                >
                  <span>Browse Catalog</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4">
                {recommendedProducts.map((item) => {
                  const itemImgs = parseImagesList(item.images)
                  const thumb = itemImgs[0] || null
                  const itemSeller = Array.isArray(item.profiles)
                    ? item.profiles[0]
                    : item.profiles
                  const itemSellerName =
                    itemSeller?.business_name ||
                    itemSeller?.full_name ||
                    'Abuja Store'
                  const itemVerified =
                    itemSeller?.tech_trust_status === 'verified'
                  const itemDistrict =
                    itemSeller?.district || item.location || 'Abuja'

                  return (
                    <div
                      key={item.id}
                      className="group bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-500/60 dark:hover:border-blue-500/50 rounded-2xl overflow-hidden flex flex-col transition-all shadow-2xs hover:shadow-md"
                    >
                      <Link
                        href={`/products/${item.id}`}
                        className="block relative aspect-[4/3] bg-slate-100 dark:bg-slate-800/70 overflow-hidden"
                      >
                        {thumb ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={thumb}
                            alt={item.title}
                            className="w-full h-full object-contain p-2 group-hover:scale-105 transition-transform duration-300"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-slate-400">
                            <Package className="w-6 h-6" />
                          </div>
                        )}
                        <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md bg-slate-900/80 text-white text-[9px] font-bold capitalize backdrop-blur-xs">
                          {item.condition?.replace(/_/g, ' ') || 'Verified'}
                        </span>
                      </Link>

                      <div className="p-2.5 sm:p-3.5 flex-1 flex flex-col justify-between gap-2">
                        <div className="space-y-0.5 min-w-0">
                          <Link
                            href={`/products/${item.id}`}
                            className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 line-clamp-1 leading-snug"
                          >
                            {item.title}
                          </Link>
                          <div className="flex items-center gap-1 text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 min-w-0">
                            <span className="truncate">{itemSellerName}</span>
                            {itemVerified && (
                              <ShieldCheck className="w-3 h-3 text-emerald-500 shrink-0" />
                            )}
                          </div>
                          <p className="text-[10px] text-slate-400 flex items-center gap-0.5 truncate">
                            <MapPin className="w-2.5 h-2.5 shrink-0" />
                            <span className="truncate">{itemDistrict}</span>
                          </p>
                        </div>

                        <div className="flex items-center justify-between gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                          <span className="font-black text-xs sm:text-sm text-blue-600 dark:text-blue-400 truncate">
                            ₦{Number(item.price || 0).toLocaleString()}
                          </span>
                          {user && (
                            <AddToCartButton
                              product={{
                                id: item.id,
                                title: item.title,
                                price: Number(item.price || 0),
                                images: item.images,
                                seller_id: item.seller_id,
                                condition: item.condition || undefined,
                                brand: item.brand || undefined,
                                profiles: item.profiles,
                              }}
                              variant="icon"
                            />
                          )}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>
          )}

          {/* More from this Seller */}
          {moreFromSeller.length > 0 && (
            <section className="space-y-3 pt-3 sm:pt-4 border-t border-slate-200/80 dark:border-slate-800">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-sm sm:text-base font-black tracking-tight text-slate-900 dark:text-white">
                  More from {sellerName}
                </h2>
                <Link
                  href={`/sellers/${product.seller_id}`}
                  className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline"
                >
                  <span>Visit Store</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4">
                {moreFromSeller.map((item) => {
                  const itemImgs = parseImagesList(item.images)
                  const thumb = itemImgs[0] || null
                  return (
                    <div
                      key={`seller-${item.id}`}
                      className="group bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-500/60 dark:hover:border-blue-500/50 rounded-2xl overflow-hidden flex flex-col transition-all shadow-2xs hover:shadow-md"
                    >
                      <Link
                        href={`/products/${item.id}`}
                        className="block relative aspect-[4/3] bg-slate-100 dark:bg-slate-800/70 overflow-hidden"
                      >
                        {thumb ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={thumb}
                            alt={item.title}
                            className="w-full h-full object-contain p-2 group-hover:scale-105 transition-transform duration-300"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-slate-400">
                            <Package className="w-6 h-6" />
                          </div>
                        )}
                        <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md bg-slate-900/80 text-white text-[9px] font-bold capitalize backdrop-blur-xs">
                          {item.condition?.replace(/_/g, ' ') || 'Verified'}
                        </span>
                      </Link>

                      <div className="p-2.5 sm:p-3.5 flex-1 flex flex-col justify-between gap-2">
                        <Link
                          href={`/products/${item.id}`}
                          className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 line-clamp-1 leading-snug"
                        >
                          {item.title}
                        </Link>
                        <div className="flex items-center justify-between gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                          <span className="font-black text-xs sm:text-sm text-blue-600 dark:text-blue-400 truncate">
                            ₦{Number(item.price || 0).toLocaleString()}
                          </span>
                          {user && (
                            <AddToCartButton
                              product={{
                                id: item.id,
                                title: item.title,
                                price: Number(item.price || 0),
                                images: item.images,
                                seller_id: item.seller_id,
                                condition: item.condition || undefined,
                                brand: item.brand || undefined,
                                profiles: item.profiles,
                              }}
                              variant="icon"
                            />
                          )}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>
          )}
        </main>
      </div>
    </div>
  )
}