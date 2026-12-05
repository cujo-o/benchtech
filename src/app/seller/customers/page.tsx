import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { ProGate } from '@/components/seller/ProGate'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import {
  CustomersDirectoryClient,
  type CustomerDirectoryRow,
} from './CustomersDirectoryClient'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Customer Directory | BenchTech Seller',
}

export default async function SellerCustomersPage() {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/login?next=/seller/customers')

  const [{ data: profile }, { data: enquiries }, { data: orders }] =
    await Promise.all([
      supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
      supabase
        .from('enquiries')
        .select('id, buyer_name, buyer_phone, created_at')
        .eq('seller_id', user.id)
        .order('created_at', { ascending: false })
        .limit(200),
      supabase
        .from('orders')
        .select(
          'id, total_amount, order_status, created_at, buyer_id, buyer:profiles!orders_buyer_id_fkey(full_name, phone)'
        )
        .eq('seller_id', user.id)
        .neq('order_status', 'cancelled')
        .neq('order_status', 'refunded')
        .order('created_at', { ascending: false })
        .limit(200),
    ])

  const customerMap = new Map<string, CustomerDirectoryRow>()

  for (const enq of enquiries || []) {
    const key = (enq.buyer_phone || enq.buyer_name || enq.id).trim().toLowerCase()
    if (!customerMap.has(key)) {
      customerMap.set(key, {
        id: enq.id,
        name: enq.buyer_name || 'Prospective Buyer',
        phone: enq.buyer_phone || null,
        totalOrders: 0,
        totalSpent: 0,
        lastContact: enq.created_at,
        type: 'enquirer',
      })
    }
  }

  for (const ord of orders || []) {
    const buyerObj = Array.isArray(ord.buyer) ? ord.buyer[0] : ord.buyer
    const buyerPhone = buyerObj?.phone || null
    const buyerName = buyerObj?.full_name || 'BenchTech Buyer'
    const key = (buyerPhone || ord.buyer_id || ord.id).trim().toLowerCase()

    if (customerMap.has(key)) {
      const existing = customerMap.get(key)!
      existing.totalOrders += 1
      existing.totalSpent += Number(ord.total_amount) || 0
      existing.type = 'paying_customer'
      if (!existing.phone && buyerPhone) existing.phone = buyerPhone
    } else {
      customerMap.set(key, {
        id: ord.buyer_id || ord.id,
        name: buyerName,
        phone: buyerPhone,
        totalOrders: 1,
        totalSpent: Number(ord.total_amount) || 0,
        lastContact: ord.created_at,
        type: 'paying_customer',
      })
    }
  }

  const customersList = Array.from(customerMap.values())
  const totalCustomers = customersList.length
  const payingCustomers = customersList.filter(
    (c) => c.type === 'paying_customer'
  ).length

  return (
    <ProGate
      profile={profile}
      featureTitle="Customer Directory & CRM"
      featureDescription="Manage relationships with buyers who have enquired or purchased devices from your Abuja storefront."
    >
      <div className="space-y-6">
        <div className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xs">
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
              Customer Directory
            </h1>
            <Badge className="bg-purple-100 dark:bg-purple-950 text-purple-800 dark:text-purple-300 text-[10px] font-black uppercase">
              Pro Feature
            </Badge>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Contact history, repeat order values, and buyer communication records.
          </p>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
          <Card className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              Total Contacts
            </span>
            <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">
              {totalCustomers}
            </p>
            <p className="text-[10px] text-slate-400">Enquiries &amp; buyers</p>
          </Card>

          <Card className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              Paying Buyers
            </span>
            <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
              {payingCustomers}
            </p>
            <p className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">
              Completed checkout orders
            </p>
          </Card>

          <Card className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs col-span-2 lg:col-span-1">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              Active Enquiries
            </span>
            <p className="text-2xl font-black text-blue-600 dark:text-blue-400 mt-1">
              {enquiries?.length || 0}
            </p>
            <p className="text-[10px] text-slate-400">Incoming device inquiries</p>
          </Card>
        </div>

        <CustomersDirectoryClient customers={customersList} />
      </div>
    </ProGate>
  )
}
