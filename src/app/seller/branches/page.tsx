import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getAdminDb } from '@/lib/supabase/admin'
import { ProGate } from '@/components/seller/ProGate'
import type { SellerBranch, BranchStockTransfer } from '@/app/seller/proActions'
import { BranchesClient } from './BranchesClient'
import { Building2 } from 'lucide-react'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Multi-Branch Store Management | BenchTech Seller Pro',
}

export default async function SellerBranchesPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/login?next=/seller/branches')

  const adminDb = getAdminDb()
  const [{ data: profile }, { data: events }, { data: products }, { data: orders }] =
    await Promise.all([
      adminDb.from('profiles').select('*').eq('id', user.id).maybeSingle(),
      adminDb
        .from('audit_events')
        .select('id, action, target_id, result, metadata, created_at')
        .eq('actor_id', user.id)
        .in('action', [
          'seller_store_branch',
          'seller_branch_stock_transfer',
          'seller_order_branch_assignment',
        ])
        .order('created_at', { ascending: false })
        .limit(200),
      adminDb
        .from('products')
        .select('id, title, price, specs')
        .eq('seller_id', user.id)
        .order('created_at', { ascending: false })
        .limit(100),
      adminDb
        .from('orders')
        .select('id, order_number, total_amount, order_status, created_at')
        .eq('seller_id', user.id)
        .order('created_at', { ascending: false })
        .limit(50),
    ])

  const branches: SellerBranch[] = []
  const transfers: BranchStockTransfer[] = []
  const orderBranchMap = new Map<string, string>()

  for (const ev of events || []) {
    const m = (ev.metadata || {}) as Record<string, unknown>
    if (ev.action === 'seller_store_branch' && ev.result !== 'deleted') {
      branches.push({
        id: ev.id,
        name: String(m.name || 'Branch'),
        district: String(m.district || 'Abuja'),
        address: String(m.address || ''),
        phone: String(m.phone || ''),
        operatingHours: String(m.operatingHours || ''),
        managerName: String(m.managerName || ''),
        isPrimary: Boolean(m.isPrimary),
        stockByProduct:
          (m.stockByProduct as SellerBranch['stockByProduct']) || {},
        createdAt: ev.created_at,
      })
    } else if (ev.action === 'seller_branch_stock_transfer') {
      transfers.push({
        id: ev.id,
        fromBranchId: String(m.fromBranchId || ''),
        fromBranchName: String(m.fromBranchName || ''),
        toBranchId: String(m.toBranchId || ''),
        toBranchName: String(m.toBranchName || ''),
        productId: String(m.productId || ''),
        productTitle: String(m.productTitle || 'Product'),
        quantity: Number(m.quantity || 0),
        note: String(m.note || ''),
        status: (ev.result as BranchStockTransfer['status']) || 'pending',
        createdAt: ev.created_at,
        confirmedAt: m.confirmedAt ? String(m.confirmedAt) : null,
      })
    } else if (
      ev.action === 'seller_order_branch_assignment' &&
      ev.target_id &&
      !orderBranchMap.has(ev.target_id)
    ) {
      orderBranchMap.set(ev.target_id, String(m.branchId || ev.result || ''))
    }
  }

  const enrichedOrders = (orders || []).map((o) => ({
    ...o,
    assignedBranchId: orderBranchMap.get(o.id) || null,
  }))

  return (
    <ProGate
      profile={profile as Record<string, unknown> | null}
      requiredTier="pro_max"
      featureTitle="Multi-Branch Store Management"
      featureDescription="Manage multiple Abuja shop locations, per-branch inventory allocations, auditable inter-branch transfers, and branch order routing on Seller Pro Max."
    >
      <div className="space-y-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs">
          <div className="flex items-center gap-2">
            <Building2 className="w-5 h-5 text-purple-600 dark:text-purple-400" />
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900 dark:text-white">
              Multi-Branch Store Management
            </h1>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Operate multiple physical Abuja locations under one account with separate branch inventories, auditable stock transfers, and per-branch order performance.
          </p>
        </div>

        <BranchesClient
          branches={branches}
          transfers={transfers}
          products={(products || []).map((p) => {
            const sp = (p.specs || {}) as Record<string, unknown>
            return {
              id: p.id,
              title: p.title,
              price: Number(p.price || 0),
              stock_quantity: Number(sp.stock_quantity ?? 1),
            }
          })}
          orders={enrichedOrders}
        />
      </div>
    </ProGate>
  )
}
