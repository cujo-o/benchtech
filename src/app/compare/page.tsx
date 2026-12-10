import { Suspense } from 'react'
import { createClient } from '@/lib/supabase/server'
import { stripSensitiveSpecs } from '@/lib/supabase/admin'
import { Navbar } from '@/components/Navbar'
import { BuyerSidebar } from '@/components/storefront/BuyerSidebar'
import { CompareClient } from './CompareClient'
import { Loader2 } from 'lucide-react'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Compare Tech Specs | BenchTech Abuja',
  description: 'Side-by-side technical hardware and price comparison.',
}

export default async function ComparePage({
  searchParams,
}: {
  searchParams: Promise<{ ids?: string }>
}) {
  const params = await searchParams
  const rawIds = (params?.ids || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 4)

  let initialProducts: Array<Record<string, unknown>> = []
  if (rawIds.length > 0) {
    const supabase = await createClient()
    const { data } = await supabase
      .from('products')
      .select(
        'id, title, brand, model, category, condition, price, images, specs, location, seller_id, profiles!products_seller_id_fkey(district)'
      )
      .in('id', rawIds)
      .eq('status', 'published')

    initialProducts = (data || []).map((p) => {
      const cleanSpecs = stripSensitiveSpecs(p.specs as Record<string, unknown> | null)
      return {
        ...p,
        description: String(cleanSpecs.description || cleanSpecs.primary_spec || ''),
        specs: cleanSpecs,
      }
    })
  }

  return (
    <div className="min-h-dvh bg-slate-50 dark:bg-slate-950 flex flex-col">
      <Navbar />

      <div className="max-w-[1700px] w-full mx-auto flex flex-1">
        <BuyerSidebar />

        <main className="flex-1 min-w-0 p-3.5 sm:p-6 lg:p-8">
          <Suspense
            fallback={
              <div className="min-h-[400px] flex items-center justify-center">
                <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
              </div>
            }
          >
            <CompareClient initialProducts={initialProducts} />
          </Suspense>
        </main>
      </div>
    </div>
  )
}
