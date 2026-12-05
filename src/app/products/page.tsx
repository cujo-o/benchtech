import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { Navbar } from '@/components/Navbar'
import { BuyerSidebar } from '@/components/storefront/BuyerSidebar'
import { CompareDrawer } from '@/components/CompareDrawer'
import { ProductsCatalogClient } from './ProductsCatalogClient'
import { ArrowLeft } from 'lucide-react'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Explore Hardware Catalog | BenchTech Abuja',
  description:
    'Search and filter verified laptops, smartphones, gaming consoles, and accessories in Abuja.',
}

export default async function ProductsCatalogPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; q?: string; condition?: string }>
}) {
  const params = await searchParams
  const supabase = await createClient()

  const [
    {
      data: { user },
    },
    { data: products },
  ] = await Promise.all([
    supabase.auth.getUser(),
    supabase
      .from('products')
      .select(
        '*, profiles!products_seller_id_fkey(business_name, full_name, district, tech_trust_status)'
      )
      .eq('status', 'published')
      .order('is_featured', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false })
      .limit(120),
  ])

  const filteredByCondition =
    params?.condition && params.condition !== 'all'
      ? (products || []).filter((p) => p.condition === params.condition)
      : products || []

  return (
    <div className="min-h-dvh bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      <Navbar />
      <CompareDrawer />

      <div className="w-full flex flex-1">
        {user && <BuyerSidebar />}

        <main className="flex-1 min-w-0 p-3.5 sm:p-6 lg:p-8">
          <div className="max-w-[1440px] mx-auto space-y-4">
            {!user && (
              <div>
                <Link
                  href="/"
                  className="inline-flex items-center gap-1.5 text-xs lg:text-sm font-bold text-slate-500 hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-400 transition"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to Home</span>
                </Link>
              </div>
            )}

            <ProductsCatalogClient
              initialProducts={filteredByCondition}
              initialCategory={params?.category || 'all'}
              initialQuery={params?.q || ''}
              isAuthenticated={Boolean(user)}
            />
          </div>
        </main>
      </div>
    </div>
  )
}