import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { ProGate } from '@/components/seller/ProGate'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { InventoryManagerClient } from './InventoryManagerClient'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Inventory Manager | BenchTech Seller',
}

export default async function InventoryPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/login?next=/seller/inventory')

  const [{ data: profile }, { data: products }] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
    supabase
      .from('products')
      .select('*')
      .eq('seller_id', user.id)
      .order('created_at', { ascending: false })
      .limit(200),
  ])

  const normalized = (products || []).map((p) => {
    const sp = (p.specs || {}) as Record<string, unknown>
    const qty =
      p.stock_quantity !== null && p.stock_quantity !== undefined
        ? Number(p.stock_quantity)
        : sp.stock_quantity !== null && sp.stock_quantity !== undefined
        ? Number(sp.stock_quantity)
        : p.stock !== null && p.stock !== undefined
        ? Number(p.stock)
        : 1
    return {
      id: p.id,
      title: p.title,
      brand: p.brand,
      category: p.category,
      price: Number(p.price || 0),
      stock_quantity: qty,
      status: p.status || 'published',
      imageUrl: Array.isArray(p.images) ? p.images[0] || null : null,
    }
  })

  const totalCount = normalized.length
  const outOfStockCount = normalized.filter(
    (p) => p.status === 'sold' || p.stock_quantity <= 0
  ).length
  const lowStockCount = normalized.filter(
    (p) => p.status !== 'sold' && p.stock_quantity > 0 && p.stock_quantity <= 2
  ).length
  const inStockCount = totalCount - outOfStockCount

  return (
    <ProGate
      profile={profile}
      featureTitle="Inventory Management"
      featureDescription="Keep track of real stock levels, low-stock alerts, and perform instant inline price and quantity updates across your Abuja stores."
    >
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xs">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
                Inventory Management
              </h1>
              <Badge className="bg-purple-100 dark:bg-purple-950 text-purple-800 dark:text-purple-300 text-[10px] font-black uppercase">
                Pro Feature
              </Badge>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              Track accurate stock quantities, spot low-stock items early, and apply inline price or stock updates.
            </p>
          </div>

          <Link
            href="/seller/listings/new"
            className="inline-flex items-center justify-center bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl h-10 px-4 shrink-0"
          >
            + Add Item
          </Link>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <Card className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              Total Products
            </span>
            <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">
              {totalCount}
            </p>
            <p className="text-[10px] text-slate-400">All registered SKUs</p>
          </Card>

          <Card className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              In Stock
            </span>
            <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
              {inStockCount}
            </p>
            <p className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">
              Available for Abuja buyers
            </p>
          </Card>

          <Card className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              Low Stock Warning
            </span>
            <p className="text-2xl font-black text-amber-500 mt-1">
              {lowStockCount}
            </p>
            <p className="text-[10px] text-amber-600 font-semibold">
              2 units or fewer remaining
            </p>
          </Card>

          <Card className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              Out of Stock
            </span>
            <p className="text-2xl font-black text-slate-400 mt-1">
              {outOfStockCount}
            </p>
            <p className="text-[10px] text-slate-400">Sold or zero units</p>
          </Card>
        </div>

        <InventoryManagerClient items={normalized} />
      </div>
    </ProGate>
  )
}
