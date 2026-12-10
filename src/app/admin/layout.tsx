import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getAdminDb, isAdminProfile } from '@/lib/supabase/admin'
import { AdminSidebar } from '@/components/admin/AdminSidebar'

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login?next=/admin')
  }

  const adminDb = getAdminDb()

  const { data: viewerProfile } = await adminDb
    .from('profiles')
    .select('role, roles, is_admin')
    .eq('id', user.id)
    .maybeSingle()

  if (!isAdminProfile(viewerProfile)) {
    redirect('/feed')
  }

  const [
    verificationsRes,
    ordersRes,
    disputesRes,
    withdrawalsRes,
    ticketsRes,
  ] = await Promise.all([
    adminDb
      .from('seller_verifications')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'under_review'),
    adminDb
      .from('orders')
      .select('id', { count: 'exact', head: true })
      .neq('delivery_status', 'verified')
      .neq('order_status', 'cancelled'),
    adminDb
      .from('disputes')
      .select('id', { count: 'exact', head: true })
      .in('status', [
        'opened',
        'awaiting_buyer_evidence',
        'awaiting_seller_response',
        'under_review',
        'escalated',
      ]),
    adminDb
      .from('audit_events')
      .select('id', { count: 'exact', head: true })
      .eq('action', 'seller_requested_bank_withdrawal')
      .eq('result', 'processing'),
    adminDb
      .from('support_tickets')
      .select('id', { count: 'exact', head: true })
      .neq('status', 'resolved')
      .neq('status', 'closed'),
  ])

  const counts = {
    pendingVerifications: verificationsRes.count || 0,
    pendingOrders: ordersRes.count || 0,
    openDisputes: disputesRes.count || 0,
    pendingPayouts: withdrawalsRes.count || 0,
    openTickets: ticketsRes.count || 0,
  }

  return (
    <div className="min-h-dvh bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col lg:flex-row">
      <AdminSidebar counts={counts} />
      <div className="flex-1 min-w-0 flex flex-col">
        <main className="flex-1 p-3 sm:p-6 lg:p-8 max-w-[1600px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  )
}
