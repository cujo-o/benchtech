import { getAdminDb } from '@/lib/supabase/admin'

export interface AdminSidebarCounts {
  pendingVerifications: number
  pendingOrders: number
  openDisputes: number
  pendingPayouts: number
  openTickets: number
}

const ADMIN_COUNTS_TTL_MS = 15_000 // 15s short TTL eliminates 5 COUNT queries per admin click

let cachedCounts: { data: AdminSidebarCounts; expiresAt: number } | null = null
let inFlightPromise: Promise<AdminSidebarCounts> | null = null

export function invalidateAdminSidebarCountsCache() {
  cachedCounts = null
}

export async function getAdminSidebarCounts(): Promise<AdminSidebarCounts> {
  const now = Date.now()
  if (cachedCounts && cachedCounts.expiresAt > now) {
    return cachedCounts.data
  }
  if (inFlightPromise) {
    return inFlightPromise
  }

  inFlightPromise = (async () => {
    try {
      const adminDb = getAdminDb()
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

      const data: AdminSidebarCounts = {
        pendingVerifications: verificationsRes.count || 0,
        pendingOrders: ordersRes.count || 0,
        openDisputes: disputesRes.count || 0,
        pendingPayouts: withdrawalsRes.count || 0,
        openTickets: ticketsRes.count || 0,
      }
      cachedCounts = { data, expiresAt: Date.now() + ADMIN_COUNTS_TTL_MS }
      return data
    } finally {
      inFlightPromise = null
    }
  })()

  return inFlightPromise
}
