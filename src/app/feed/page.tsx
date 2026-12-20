import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient, getRequestUser, getRequestProfile } from '@/lib/supabase/server'
import { getSponsoredProducts } from '@/lib/ads/getSponsoredProducts'
import { Navbar } from '@/components/Navbar'
import { BuyerSidebar } from '@/components/storefront/BuyerSidebar'
import { BuyerRightSidebar } from '@/components/storefront/BuyerRightSidebar'
import { AdImpressionTracker } from '@/components/storefront/AdImpressionTracker'
import { AdProductCardWrapper } from '@/components/storefront/AdProductCardWrapper'
import { SaveButton } from '@/components/SaveButton'
import { AddToCartButton } from '@/components/cart/AddToCartButton'
import { getActiveDealPricing } from '@/lib/promotions/dealPricing'
import { Button } from '@/components/ui/button'
import {
  ShieldCheck,
  ArrowRight,
  MapPin,
  Package,
  Compass,
  Scale,
  Wrench,
  Tag,
  BookOpen,
  Smartphone,
  Laptop,
  Gamepad2,
  Headphones,
  Camera,
  Wifi,
  Home,
  Watch,
  Tablet,
  Monitor,
  LayoutGrid,
  GraduationCap,
  Lock,
} from 'lucide-react'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Marketplace Feed | BenchTech Abuja',
  description: 'Buy, compare, and sell verified electronics and hardware in Abuja.',
}

const HERO_HARDWARE_BACKGROUNDS = [
  'https://images.unsplash.com/photo-1526738549149-8e07eca6c147?auto=format&fit=crop&w=1600&q=80',
  'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?auto=format&fit=crop&w=1600&q=80',
  'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=1600&q=80',
  'https://images.unsplash.com/photo-1606144042614-b2417e99c4e3?auto=format&fit=crop&w=1600&q=80',
  'https://images.unsplash.com/photo-1527443224154-c4a3942d3acf?auto=format&fit=crop&w=1600&q=80',
  'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&w=1600&q=80',
]

function resolveFirstImage(images: any): string | null {
  if (!images) return null
  if (Array.isArray(images)) return images[0] || null
  if (typeof images === 'string') {
    try {
      const parsed = JSON.parse(images)
      if (Array.isArray(parsed)) return parsed[0] || null
    } catch {
      return images.startsWith('http') ? images : null
    }
  }
  return null
}

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items]
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}

const CATEGORIES = [
  { label: 'Phones', href: '/products?category=phones', icon: Smartphone },
  { label: 'Laptops', href: '/products?category=laptops', icon: Laptop },
  { label: 'Gaming', href: '/products?category=gaming', icon: Gamepad2 },
  { label: 'Accessories', href: '/products?category=accessories', icon: Headphones },
  { label: 'Cameras', href: '/products?category=cameras', icon: Camera },
  { label: 'Networking', href: '/products?category=networking', icon: Wifi },
  { label: 'Smart Home', href: '/products?category=smart_home', icon: Home },
  { label: 'Wearables', href: '/products?category=wearables', icon: Watch },
  { label: 'Tablets', href: '/products?category=tablets', icon: Tablet },
  { label: 'Monitors', href: '/products?category=monitors', icon: Monitor },
  { label: 'View All', href: '/products', icon: LayoutGrid },
]

export default async function MarketplaceFeedPage() {
  const [user, supabase] = await Promise.all([getRequestUser(), createClient()])

  if (!user) {
    redirect('/')
  }

  const heroBgUrl =
    HERO_HARDWARE_BACKGROUNDS[
      Math.floor(Math.random() * HERO_HARDWARE_BACKGROUNDS.length)
    ]

  const [profile, sponsoredResults, { data: rawProducts }] = await Promise.all([
    getRequestProfile(),
    getSponsoredProducts({ limit: 8 }).catch(() => []),
    supabase
      .from('products')
      .select(
        '*, profiles!products_seller_id_fkey(business_name, full_name, district, tech_trust_status)'
      )
      .eq('status', 'published')
      .limit(48),
  ])

  const userRoles: string[] = Array.isArray(profile?.roles)
    ? profile.roles
    : profile?.role
    ? [profile.role]
    : []
  const isSeller =
    Boolean(profile?.business_name) ||
    profile?.is_seller === true ||
    profile?.role === 'seller' ||
    userRoles.includes('seller') ||
    profile?.role === 'admin'

  const seenIds = new Set<string>()
  const feedItems: Array<{
    product: any
    isSponsored: boolean
    campaignId?: string
    sellerId?: string
  }> = []

  for (const sp of sponsoredResults || []) {
    if (sp?.product?.id && !seenIds.has(sp.product.id)) {
      seenIds.add(sp.product.id)
      feedItems.push({
        product: sp.product,
        isSponsored: true,
        campaignId: sp.campaignId,
        sellerId: sp.sellerId,
      })
    }
  }

  const allPublished = rawProducts || []

  const featuredPool = shuffleArray(
    allPublished.filter((p) => p.is_featured && !seenIds.has(p.id))
  )
  for (const feat of featuredPool) {
    seenIds.add(feat.id)
    feedItems.push({
      product: feat,
      isSponsored: false,
      sellerId: feat.seller_id,
    })
  }

  const organicPool = shuffleArray(
    allPublished.filter((p) => !seenIds.has(p.id))
  )
  for (const org of organicPool) {
    seenIds.add(org.id)
    feedItems.push({
      product: org,
      isSponsored: false,
      sellerId: org.seller_id,
    })
  }

  const primaryFeedItems = feedItems.slice(0, 8)
  const remainingFeedItems = feedItems.slice(8)

  const sidebarUser = {
    id: user.id,
    email: user.email,
    fullName: profile?.full_name,
    businessName: profile?.business_name,
    role: profile?.role,
    roles: profile?.roles,
    techTrustStatus: profile?.tech_trust_status,
  }

  const renderProductCard = ({
    product,
    isSponsored,
    campaignId,
    sellerId,
  }: {
    product: any
    isSponsored: boolean
    campaignId?: string
    sellerId?: string
  }) => {
    const firstImage = resolveFirstImage(product.images)
    const sellerProfile = Array.isArray(product.profiles)
      ? product.profiles[0]
      : product.profiles
    const sellerName =
      sellerProfile?.business_name || sellerProfile?.full_name || 'Vendor'
    const isVerifiedSeller = sellerProfile?.tech_trust_status === 'verified'
    const district = sellerProfile?.district || 'Abuja'
    const deal = getActiveDealPricing(
      product.price,
      product.specs as Record<string, unknown> | null
    )

    return (
      <div
        key={product.id}
        className="relative bg-white dark:bg-[#0b111e] border border-slate-200/90 dark:border-slate-800/90 hover:border-blue-500/60 dark:hover:border-blue-500/60 rounded-2xl overflow-hidden flex flex-col justify-between transition shadow-2xs hover:shadow-md"
      >
        <SaveButton product={product} />

        <AdProductCardWrapper
          productId={product.id}
          sellerId={sellerId || product.seller_id}
          campaignId={campaignId}
          isSponsored={isSponsored}
        >
          <Link
            href={`/products/${product.id}`}
            className="group flex-1 flex flex-col justify-between"
          >
            <AdImpressionTracker
              productId={product.id}
              sellerId={sellerId || product.seller_id}
              campaignId={campaignId}
              isSponsored={isSponsored}
            />

            <div className="relative aspect-[4/3] w-full bg-slate-100/80 dark:bg-slate-900 flex items-center justify-center p-2.5 sm:p-3 overflow-hidden border-b border-slate-100 dark:border-slate-800/80">
              <div className="absolute top-2 left-2 z-10 flex flex-wrap items-center gap-1 max-w-[78%]">
                {isSponsored && (
                  <span className="bg-blue-600 text-white text-[9px] lg:text-[10px] font-black uppercase px-2 py-0.5 rounded-md shadow-2xs">
                    Featured
                  </span>
                )}
                {deal.hasActiveDeal && (
                  <span className="bg-rose-600 text-white text-[9px] lg:text-[10px] font-black px-1.5 py-0.5 rounded-md shadow-2xs">
                    -{deal.discountPercent}%
                  </span>
                )}
                <span className="bg-slate-900/85 text-white text-[9px] lg:text-[10px] font-bold capitalize px-2 py-0.5 rounded-md backdrop-blur-xs">
                  {product.condition?.replace(/_/g, ' ') || 'Used'}
                </span>
              </div>

              {firstImage ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={firstImage}
                  alt={product.title}
                  loading="lazy"
                  className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-300"
                />
              ) : (
                <Package className="w-8 h-8 text-slate-300 dark:text-slate-600" />
              )}
            </div>

            <div className="p-2.5 sm:p-3.5 lg:p-4 space-y-1">
              <h3 className="text-xs sm:text-sm lg:text-[15px] font-bold text-slate-900 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition line-clamp-1">
                {product.title}
              </h3>

              <div className="flex items-center justify-between gap-1 text-[11px] lg:text-xs text-slate-500 dark:text-slate-400">
                <span className="flex items-center gap-1 truncate font-medium">
                  <span className="truncate">{sellerName}</span>
                  {isVerifiedSeller && (
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  )}
                </span>
                <span className="flex items-center gap-0.5 text-[10px] lg:text-[11px] text-slate-400 shrink-0">
                  <MapPin className="w-2.5 h-2.5 lg:w-3 lg:h-3" />
                  {district}
                </span>
              </div>
            </div>
          </Link>
        </AdProductCardWrapper>

        <div className="px-2.5 sm:px-3.5 lg:px-4 pb-2.5 sm:pb-3 lg:pb-3.5 pt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <span className="text-sm sm:text-base lg:text-lg font-black text-slate-900 dark:text-white block leading-tight">
              ₦{Number(product.price).toLocaleString()}
            </span>
            {deal.hasActiveDeal && deal.originalPrice && (
              <span className="text-[10px] sm:text-[11px] font-semibold text-slate-400 line-through">
                ₦{deal.originalPrice.toLocaleString()}
              </span>
            )}
          </div>
          <AddToCartButton product={product} variant="icon" />
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col transition-colors">
      <Navbar />

      {/* Full-width shell: sidebars stay pinned flush to viewport edges on every PC */}
      <div className="w-full flex flex-1">
        <BuyerSidebar />

        <main className="flex-1 min-w-0 px-3 py-3 sm:px-5 sm:py-4 lg:px-6 lg:py-5">
          <div className="max-w-[1440px] mx-auto space-y-4 lg:space-y-5">
            {/* 1. FULL-WIDTH CLEAN BANNER (Compact on mobile, bold wide visual on PC) */}
            <section className="relative w-full rounded-2xl sm:rounded-3xl overflow-hidden bg-slate-900 border border-slate-800 px-4 py-4 sm:px-8 sm:py-7 sm:min-h-[168px] lg:min-h-[192px] flex items-end text-white shadow-xs">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={heroBgUrl}
                alt="BenchTech Hardware"
                className="absolute inset-0 w-full h-full object-cover object-center opacity-70 sm:opacity-80"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-slate-950/90 via-slate-950/55 to-slate-950/15" />

              <div className="relative z-10 w-full flex flex-col sm:flex-row sm:items-end justify-between gap-3.5">
                <div className="max-w-xl space-y-1 sm:space-y-1.5">
                  <h1 className="text-xl sm:text-3xl lg:text-4xl font-black tracking-tight text-white leading-tight">
                    Verified Tech in Abuja
                  </h1>
                  <p className="text-xs sm:text-sm text-slate-200 font-medium">
                    Inspect on delivery. Protected for 72 hours.
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <Link href="/products">
                    <Button className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl h-9 lg:h-10 px-4 lg:px-5 gap-1.5 cursor-pointer shadow-sm">
                      <span>Shop Now</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Button>
                  </Link>
                  <Link href="/help">
                    <Button
                      variant="outline"
                      className="bg-slate-950/65 hover:bg-slate-900 text-white border-white/25 font-bold text-xs rounded-xl h-9 lg:h-10 px-3.5 cursor-pointer backdrop-blur-md"
                    >
                      Safety Guide
                    </Button>
                  </Link>
                </div>
              </div>
            </section>

            {/* 2. SINGLE-ROW CATEGORY BAR */}
            <nav
              aria-label="Shop by Category"
              className="flex items-center gap-2 overflow-x-auto pb-0.5 -mx-3 px-3 sm:mx-0 sm:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {CATEGORIES.map((cat) => {
                const Icon = cat.icon
                return (
                  <Link
                    key={cat.label}
                    href={cat.href}
                    className="group shrink-0 inline-flex items-center gap-1.5 bg-white dark:bg-[#0b111e] border border-slate-200/90 dark:border-slate-800/90 hover:border-blue-500 dark:hover:border-blue-500 rounded-xl px-3 py-1.5 sm:py-2 transition shadow-2xs"
                  >
                    <Icon className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition shrink-0" />
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                      {cat.label}
                    </span>
                  </Link>
                )
              })}
            </nav>

            {/* 3. LIVE PRODUCTS — IMMEDIATELY ABOVE THE FOLD */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm lg:text-base font-black text-slate-900 dark:text-white">
                  Explore Tech
                </h2>
                <Link
                  href="/products"
                  className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1"
                >
                  <span>View All</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              {primaryFeedItems.length > 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
                  {primaryFeedItems.map(renderProductCard)}
                </div>
              ) : (
                <div className="bg-white dark:bg-[#0b111e] border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center space-y-2">
                  <Package className="w-7 h-7 text-slate-300 dark:text-slate-600 mx-auto" />
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
                    No listings found
                  </p>
                </div>
              )}
            </section>

            {/* 4. TOOLS (All 5 preserved — clean concise copy) */}
            <section className="space-y-3">
              <h2 className="text-sm lg:text-base font-black text-slate-900 dark:text-white">
                Tools
              </h2>

              <div className="flex overflow-x-auto snap-x snap-mandatory gap-3 pb-1 -mx-3 px-3 sm:mx-0 sm:px-0 sm:grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 sm:gap-3.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                <div className="w-[215px] shrink-0 snap-start sm:w-auto bg-white dark:bg-[#0b111e] border border-slate-200/90 dark:border-slate-800/90 rounded-2xl p-4 flex flex-col justify-between space-y-3.5 shadow-2xs">
                  <div className="space-y-2">
                    <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/80 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                      <Compass className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white">
                        Tech Advisor
                      </h3>
                      <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Match devices to your budget.
                      </p>
                    </div>
                  </div>
                  <Link href="/assistant" className="block">
                    <Button className="w-full h-8.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl gap-1 cursor-pointer">
                      <span>Start</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Button>
                  </Link>
                </div>

                <div className="w-[215px] shrink-0 snap-start sm:w-auto bg-white dark:bg-[#0b111e] border border-slate-200/90 dark:border-slate-800/90 rounded-2xl p-4 flex flex-col justify-between space-y-3.5 shadow-2xs">
                  <div className="space-y-2">
                    <div className="w-8 h-8 rounded-xl bg-purple-50 dark:bg-purple-950/80 text-purple-600 dark:text-purple-400 flex items-center justify-center">
                      <Scale className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white">
                        Compare Tech
                      </h3>
                      <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Side-by-side specs and prices.
                      </p>
                    </div>
                  </div>
                  <Link href="/compare" className="block">
                    <Button className="w-full h-8.5 bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs rounded-xl gap-1 cursor-pointer">
                      <span>Compare</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Button>
                  </Link>
                </div>

                <div className="w-[215px] shrink-0 snap-start sm:w-auto bg-white dark:bg-[#0b111e] border border-slate-200/90 dark:border-slate-800/90 rounded-2xl p-4 flex flex-col justify-between space-y-3.5 shadow-2xs">
                  <div className="space-y-2">
                    <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/80 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                      <Wrench className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white">
                        Build My Setup
                      </h3>
                      <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Plan gadgets and accessories.
                      </p>
                    </div>
                  </div>
                  <Link href="/build" className="block">
                    <Button className="w-full h-8.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl gap-1 cursor-pointer">
                      <span>Build Setup</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Button>
                  </Link>
                </div>

                <div className="w-[215px] shrink-0 snap-start sm:w-auto bg-white dark:bg-[#0b111e] border border-slate-200/90 dark:border-slate-800/90 rounded-2xl p-4 flex flex-col justify-between space-y-3.5 shadow-2xs">
                  <div className="space-y-2">
                    <div className="w-8 h-8 rounded-xl bg-orange-50 dark:bg-orange-950/80 text-orange-600 dark:text-orange-400 flex items-center justify-center">
                      <Tag className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white">
                        Sell Your Tech
                      </h3>
                      <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        List devices for Abuja buyers.
                      </p>
                    </div>
                  </div>
                  <Link
                    href={isSeller ? '/seller/listings/new' : '/seller/onboarding'}
                    className="block"
                  >
                    <Button className="w-full h-8.5 bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs rounded-xl gap-1 cursor-pointer">
                      <span>Start Selling</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Button>
                  </Link>
                </div>

                <div className="w-[215px] shrink-0 snap-start sm:w-auto bg-white dark:bg-[#0b111e] border border-slate-200/90 dark:border-slate-800/90 rounded-2xl p-4 flex flex-col justify-between space-y-3.5 shadow-2xs sm:col-span-2 lg:col-span-2 xl:col-span-1">
                  <div className="space-y-2">
                    <div className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-950/80 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                      <BookOpen className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white">
                        Learn Tech
                      </h3>
                      <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Checklists and safety guides.
                      </p>
                    </div>
                  </div>
                  <Link href="/help" className="block">
                    <Button className="w-full h-8.5 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl gap-1 cursor-pointer">
                      <span>Safety Guide</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Button>
                  </Link>
                </div>
              </div>
            </section>

            {/* 5. MORE LISTINGS */}
            {remainingFeedItems.length > 0 && (
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm lg:text-base font-black text-slate-900 dark:text-white">
                    More Listings
                  </h2>
                  <Link
                    href="/products"
                    className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1"
                  >
                    <span>Browse All</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
                  {remainingFeedItems.map(renderProductCard)}
                </div>
              </section>
            )}

            {/* 6. SERVICES & PROGRAMS (All 3 preserved — clean concise copy) */}
            <section className="space-y-3">
              <h2 className="text-sm lg:text-base font-black text-slate-900 dark:text-white">
                Services &amp; Programs
              </h2>

              <div className="flex overflow-x-auto snap-x snap-mandatory gap-3 pb-1 -mx-3 px-3 md:mx-0 md:px-0 md:grid md:grid-cols-3 md:gap-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                <div className="w-[255px] shrink-0 snap-start md:w-auto bg-white dark:bg-[#0b111e] border border-slate-200/90 dark:border-slate-800/90 rounded-2xl p-4 sm:p-5 flex flex-col justify-between space-y-3.5 shadow-2xs">
                  <div className="space-y-2">
                    <div className="w-8 h-8 rounded-xl bg-rose-50 dark:bg-rose-950/70 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                      <ShieldCheck className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white">
                        TechPass Membership
                      </h3>
                      <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Free delivery and verified store records.
                      </p>
                    </div>
                  </div>
                  <Link href="/subscription" className="block">
                    <Button
                      variant="outline"
                      className="w-full h-9 text-xs font-bold rounded-xl border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      View Membership
                    </Button>
                  </Link>
                </div>

                <div className="w-[255px] shrink-0 snap-start md:w-auto bg-white dark:bg-[#0b111e] border border-slate-200/90 dark:border-slate-800/90 rounded-2xl p-4 sm:p-5 flex flex-col justify-between space-y-3.5 shadow-2xs">
                  <div className="space-y-2">
                    <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/70 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                      <GraduationCap className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white">
                        Student Tech Program
                      </h3>
                      <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Campus discounts on laptops and tablets.
                      </p>
                    </div>
                  </div>
                  <Link href="/deals" className="block">
                    <Button
                      variant="outline"
                      className="w-full h-9 text-xs font-bold rounded-xl border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      View Student Pricing
                    </Button>
                  </Link>
                </div>

                <div className="w-[255px] shrink-0 snap-start md:w-auto bg-white dark:bg-[#0b111e] border border-slate-200/90 dark:border-slate-800/90 rounded-2xl p-4 sm:p-5 flex flex-col justify-between space-y-3.5 shadow-2xs">
                  <div className="space-y-2">
                    <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                      <Lock className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white">
                        TechTrust Protection
                      </h3>
                      <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Inspect hardware before releasing payment.
                      </p>
                    </div>
                  </div>
                  <Link href="/help" className="block">
                    <Button
                      variant="outline"
                      className="w-full h-9 text-xs font-bold rounded-xl border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      Inspection Protocols
                    </Button>
                  </Link>
                </div>
              </div>
            </section>
          </div>
        </main>

        <BuyerRightSidebar
          user={sidebarUser}
          activeListingsCount={feedItems.length}
        />
      </div>
    </div>
  )
}