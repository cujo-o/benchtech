import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { computeSellerReputationsBatch } from '@/lib/reputation/engine'
import {
  SELLER_SPECIALISATIONS,
  formatGeneralOperatingArea,
} from '@/lib/reputation/storefrontConstants'
import { SellerReputationBar } from '@/components/reputation/SellerReputationBar'
import { Navbar } from '@/components/Navbar'
import { BuyerSidebar } from '@/components/storefront/BuyerSidebar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  ShieldCheck,
  MapPin,
  Package,
  Calendar,
  ArrowRight,
  Search,
  Store,
  Tag,
} from 'lucide-react'
import type { Metadata } from 'next'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Verified Sellers | BenchTech',
  description:
    'Discover verified electronics stores by general operating area, specialisation, and live seller reputation score on BenchTech.',
}

const LOCATION_FILTERS = [
  'All Areas',
  'Wuse',
  'Wuse 2 / Banex',
  'Garki',
  'Maitama',
  'Gwarinpa',
  'Kubwa',
  'Utako',
  'Jabi',
  'Lagos',
  'Port Harcourt',
]

function resolveSellerAvatar(seller: Record<string, unknown>): string | null {
  return (
    (seller?.avatar_url as string) ||
    (seller?.profile_image as string) ||
    (seller?.logo_url as string) ||
    (seller?.photo_url as string) ||
    (seller?.image as string) ||
    null
  )
}

export default async function SellersDirectoryPage({
  searchParams,
}: {
  searchParams: Promise<{ district?: string; specialisation?: string; q?: string }>
}) {
  const params = await searchParams
  const selectedDistrict = params?.district || 'All Areas'
  const selectedSpec = (params?.specialisation || '').trim()
  const searchQuery = (params?.q || '').trim().toLowerCase()

  const supabase = await createClient()

  const [{ data: profiles }, { data: publishedProducts }] = await Promise.all([
    supabase
      .from('profiles')
      .select('*')
      .order('created_at', { ascending: false }),
    supabase
      .from('products')
      .select('id, seller_id')
      .eq('status', 'published'),
  ])

  const productCounts = new Map<string, number>()
  for (const prod of publishedProducts || []) {
    if (prod.seller_id) {
      productCounts.set(prod.seller_id, (productCounts.get(prod.seller_id) || 0) + 1)
    }
  }

  const allSellers = (profiles || []).filter((p) => {
    const roles: string[] = Array.isArray(p.roles) ? p.roles : p.role ? [p.role] : []
    const hasListings = (productCounts.get(p.id) || 0) > 0
    return (
      p.role === 'seller' ||
      p.is_seller === true ||
      roles.includes('seller') ||
      Boolean(p.business_name) ||
      p.tech_trust_status === 'verified' ||
      hasListings
    )
  })

  const reputationMap = await computeSellerReputationsBatch(
    allSellers.map((s) => s.id)
  )

  const filteredSellers = allSellers
    .filter((seller) => {
      const rep = reputationMap.get(seller.id)
      const storeName = (seller.business_name || seller.full_name || '').toLowerCase()
      const generalArea = (
        rep?.generalArea || formatGeneralOperatingArea(seller.district)
      ).toLowerCase()
      const bio = String(seller.bio || '').toLowerCase()
      const specs = rep?.specialisations || []

      const matchesDistrict =
        selectedDistrict === 'All Areas' ||
        selectedDistrict === 'All Abuja' ||
        generalArea.includes(selectedDistrict.toLowerCase()) ||
        (selectedDistrict === 'Wuse 2 / Banex' &&
          (generalArea.includes('wuse') || generalArea.includes('banex')))

      const matchesSpec =
        !selectedSpec ||
        specs.some((s) => s.toLowerCase() === selectedSpec.toLowerCase())

      const matchesSearch =
        !searchQuery ||
        storeName.includes(searchQuery) ||
        generalArea.includes(searchQuery) ||
        bio.includes(searchQuery) ||
        specs.some((s) => s.toLowerCase().includes(searchQuery))

      return matchesDistrict && matchesSpec && matchesSearch
    })
    .sort((a, b) => {
      const aRep = reputationMap.get(a.id)
      const bRep = reputationMap.get(b.id)
      const aVerified = a.tech_trust_status === 'verified' ? 1 : 0
      const bVerified = b.tech_trust_status === 'verified' ? 1 : 0
      if (aVerified !== bVerified) return bVerified - aVerified

      const aScore = aRep?.score || 0
      const bScore = bRep?.score || 0
      if (aScore !== bScore) return bScore - aScore

      const aCount = productCounts.get(a.id) || 0
      const bCount = productCounts.get(b.id) || 0
      return bCount - aCount
    })

  const buildFilterHref = (next: {
    district?: string
    specialisation?: string
    q?: string
  }) => {
    const qs = new URLSearchParams()
    const d = next.district ?? selectedDistrict
    const s = next.specialisation ?? selectedSpec
    const q = next.q ?? (params?.q || '')
    if (d && d !== 'All Areas') qs.set('district', d)
    if (s) qs.set('specialisation', s)
    if (q) qs.set('q', q)
    const str = qs.toString()
    return str ? `/sellers?${str}` : '/sellers'
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col transition-colors">
      <Navbar />

      <div className="max-w-[1700px] w-full mx-auto flex flex-1">
        <BuyerSidebar />

        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 space-y-6">
          {/* Header & Search Bar */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-6 h-6 text-blue-600 dark:text-blue-400 shrink-0" />
                <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900 dark:text-white">
                  Verified Sellers &amp; Store Directory
                </h1>
              </div>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                Filter trusted hardware stores by general operating area, tech specialisation, and live marketplace reputation.
              </p>
            </div>

            <form action="/sellers" method="GET" className="w-full md:w-72">
              {selectedDistrict !== 'All Areas' && (
                <input type="hidden" name="district" value={selectedDistrict} />
              )}
              {selectedSpec && (
                <input type="hidden" name="specialisation" value={selectedSpec} />
              )}
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  name="q"
                  defaultValue={params?.q || ''}
                  placeholder="Search store, area, or speciality..."
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl pl-9 pr-4 py-2.5 text-xs font-medium text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-2xs"
                />
              </div>
            </form>
          </div>

          {/* General Operating Area Filter Pills */}
          <div className="space-y-2">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1">
              <MapPin className="w-3 h-3" /> Filter by General Operating Area
            </span>
            <div className="flex items-center gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
              {LOCATION_FILTERS.map((area) => {
                const isSelected =
                  selectedDistrict.toLowerCase() === area.toLowerCase()
                return (
                  <Link
                    key={area}
                    href={buildFilterHref({ district: area })}
                    className={`px-3.5 py-2 rounded-full text-xs font-bold shrink-0 whitespace-nowrap transition ${
                      isSelected
                        ? 'bg-blue-600 text-white shadow-2xs'
                        : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {area}
                  </Link>
                )
              })}
            </div>
          </div>

          {/* Specialisation Filter Pills */}
          <div className="space-y-2">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1">
              <Tag className="w-3 h-3" /> Filter by Area of Specialisation
            </span>
            <div className="flex items-center gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
              <Link
                href={buildFilterHref({ specialisation: '' })}
                className={`px-3 py-1.5 rounded-full text-[11px] font-bold shrink-0 whitespace-nowrap transition ${
                  !selectedSpec
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                All Specialisations
              </Link>
              {SELLER_SPECIALISATIONS.map((spec) => {
                const isSelected = selectedSpec.toLowerCase() === spec.toLowerCase()
                return (
                  <Link
                    key={spec}
                    href={buildFilterHref({ specialisation: spec })}
                    className={`px-3 py-1.5 rounded-full text-[11px] font-bold shrink-0 whitespace-nowrap transition ${
                      isSelected
                        ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                        : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {spec}
                  </Link>
                )
              })}
            </div>
          </div>

          {/* Store Count */}
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            <strong className="font-bold text-slate-900 dark:text-slate-100">
              {filteredSellers.length}
            </strong>{' '}
            {filteredSellers.length === 1 ? 'store' : 'stores'} found
          </div>

          {/* Sellers Grid */}
          {filteredSellers.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
              {filteredSellers.map((seller) => {
                const storeName =
                  seller.business_name || seller.full_name || 'Vendor Store'
                const avatar = resolveSellerAvatar(seller)
                const isVerified = seller.tech_trust_status === 'verified'
                const itemCount = productCounts.get(seller.id) || 0
                const joinedYear = seller.created_at
                  ? new Date(seller.created_at).getFullYear()
                  : 2026
                const rep = reputationMap.get(seller.id)
                const generalArea =
                  rep?.generalArea || formatGeneralOperatingArea(seller.district)

                return (
                  <div
                    key={seller.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-3xl p-5 shadow-2xs hover:border-slate-300 dark:hover:border-slate-700 transition flex flex-col justify-between space-y-4"
                  >
                    <div className="space-y-3.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="w-12 h-12 rounded-2xl bg-blue-600 text-white border border-slate-200/60 dark:border-slate-700 flex items-center justify-center font-black text-base overflow-hidden shrink-0 shadow-2xs">
                          {avatar ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={avatar}
                              alt={storeName}
                              loading="lazy"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            storeName[0]?.toUpperCase() || 'S'
                          )}
                        </div>

                        {isVerified ? (
                          <Badge className="bg-emerald-50 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[10px] font-bold px-2.5 py-0.5 flex items-center gap-1">
                            <ShieldCheck className="w-3 h-3" />
                            <span>Verified</span>
                          </Badge>
                        ) : (
                          <Badge className="bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-200 dark:border-slate-700 text-[10px] font-bold px-2.5 py-0.5">
                            Seller
                          </Badge>
                        )}
                      </div>

                      <div>
                        <h2 className="text-base font-black text-slate-900 dark:text-white truncate">
                          {storeName}
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-1">
                          <MapPin className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                          <span className="truncate font-semibold text-slate-700 dark:text-slate-300">
                            {generalArea}
                          </span>
                        </p>
                      </div>

                      {seller.bio && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                          {seller.bio}
                        </p>
                      )}

                      {rep && rep.specialisations.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {rep.specialisations.slice(0, 3).map((spec) => (
                            <span
                              key={spec}
                              className="text-[10px] font-semibold px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                            >
                              {spec}
                            </span>
                          ))}
                        </div>
                      )}

                      {rep && (
                        <SellerReputationBar
                          score={rep.score}
                          tier={rep.tier}
                          tierLabel={rep.tierLabel}
                          completedOrders={rep.completedOrders}
                          hasSufficientHistory={rep.hasSufficientHistory}
                          averageRating={rep.averageRating}
                          verifiedReviewCount={rep.verifiedReviewCount}
                          compact
                        />
                      )}

                      <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
                        <span className="flex items-center gap-1 font-bold text-slate-700 dark:text-slate-300">
                          <Package className="w-3.5 h-3.5 text-blue-600" />
                          {itemCount} {itemCount === 1 ? 'listing' : 'listings'}
                        </span>
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5" />
                          Since {joinedYear}
                        </span>
                      </div>
                    </div>

                    <Link href={`/sellers/${seller.id}`} className="block">
                      <Button className="w-full h-10 bg-slate-900 hover:bg-blue-600 dark:bg-white dark:text-slate-900 dark:hover:bg-blue-500 dark:hover:text-white text-white font-bold text-xs rounded-xl gap-1.5 cursor-pointer transition">
                        <Store className="w-3.5 h-3.5" />
                        <span>View Storefront</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Button>
                    </Link>
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-10 text-center space-y-3">
              <Store className="w-8 h-8 text-slate-400 mx-auto" />
              <p className="text-sm font-black text-slate-900 dark:text-white">
                No stores match that location or specialisation filter
              </p>
              <Link href="/sellers">
                <Button variant="outline" size="sm" className="rounded-xl text-xs font-bold">
                  Reset Filters
                </Button>
              </Link>
            </div>
          )}
        </main>
      </div>
    </div>
  )
}
