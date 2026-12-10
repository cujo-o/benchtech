import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import {
  getAdminDb,
  isAdminProfile,
  isDelivererProfile,
} from '@/lib/supabase/admin'
import { getPlatformPolicyConfig } from '@/lib/platformSettings'
import { Navbar } from '@/components/Navbar'
import {
  DeliveryHubClient,
  type DeliveryOrderItem,
  type DeliveryEarningRow,
} from './DeliveryHubClient'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Delivery & Logistics Hub | BenchTech Abuja',
}

export default async function DeliveryDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>
}) {
  const params = await searchParams
  const activeTab = params?.tab || 'active'

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login?next=/delivery')
  }

  const adminDb = getAdminDb()
  const [
    { data: profile },
    { data: allProfiles },
    { data: rawOrders },
    { data: deliveryAudits },
    { data: availabilityEvent },
    { data: earningEvents },
    policy,
  ] = await Promise.all([
    adminDb.from('profiles').select('*').eq('id', user.id).maybeSingle(),
    adminDb
      .from('profiles')
      .select('id, full_name, business_name, phone')
      .limit(500),
    adminDb
      .from('orders')
      .select(
        `
        *,
        product:products(id, title, price, condition),
        buyer:profiles!orders_buyer_id_fkey(full_name, phone, district, street_address),
        seller:profiles!orders_seller_id_fkey(business_name, full_name, phone, district, street_address)
      `
      )
      .neq('order_status', 'cancelled')
      .neq('order_status', 'refunded')
      .order('created_at', { ascending: false })
      .limit(150),
    adminDb
      .from('audit_events')
      .select('target_id, actor_id, action, metadata')
      .in('action', [
        'courier_verified_delivery_handover',
        'DELIVERY_ASSIGNED',
        'PICKUP_EVIDENCE_SUBMITTED',
        'courier_claimed_delivery',
        'admin_verified_order_delivery',
        'admin_updated_order_deliverer',
      ])
      .order('created_at', { ascending: false })
      .limit(300),
    adminDb
      .from('audit_events')
      .select('result, metadata')
      .eq('actor_id', user.id)
      .eq('action', 'courier_availability_changed')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    adminDb
      .from('audit_events')
      .select('id, target_id, actor_id, result, metadata, created_at')
      .eq('action', 'delivery_partner_earning_payable')
      .order('created_at', { ascending: false })
      .limit(150),
    getPlatformPolicyConfig(),
  ])

  const isAdmin = isAdminProfile(profile)
  const isDeliverer = isDelivererProfile(profile)

  if (!isDeliverer) {
    redirect('/feed')
  }

  const profileMap = new Map<
    string,
    { id: string; full_name?: string | null; business_name?: string | null; phone?: string | null }
  >()
  for (const p of allProfiles || []) {
    profileMap.set(p.id, p)
  }

  const auditDelivererMap = new Map<string, string>()
  const pickupEvidenceOrderIds = new Set<string>()
  for (const ev of deliveryAudits || []) {
    if (ev.action === 'PICKUP_EVIDENCE_SUBMITTED' && ev.target_id) {
      pickupEvidenceOrderIds.add(ev.target_id)
    }
    if (ev.target_id && !auditDelivererMap.has(ev.target_id)) {
      const actor = ev.actor_id ? profileMap.get(ev.actor_id) : null
      const meta = (ev.metadata || {}) as Record<string, unknown>
      const name = String(
        meta.courier_name ||
          meta.delivered_by ||
          actor?.full_name ||
          actor?.business_name ||
          ''
      ).trim()
      if (name) auditDelivererMap.set(ev.target_id, name)
    }
  }

  const allOrders: DeliveryOrderItem[] = (rawOrders || []).map((o) => {
    const cProf = o.courier_id ? profileMap.get(o.courier_id) : null
    const delivererName =
      o.courier_name ||
      cProf?.full_name ||
      cProf?.business_name ||
      auditDelivererMap.get(o.id) ||
      (o.delivery_status === 'verified'
        ? o.delivery_method === 'pickup'
          ? `Store Pickup (${o.seller?.business_name || o.seller?.full_name || 'Seller'})`
          : 'Verified Courier'
        : null)

    return {
      id: o.id,
      order_number: o.order_number,
      payment_reference: o.payment_reference,
      deliveryRef: `DL-${String(o.id).replace(/-/g, '').slice(0, 6).toUpperCase()}`,
      created_at: o.created_at,
      delivered_at: o.delivered_at,
      order_status: o.order_status,
      delivery_status: o.delivery_status,
      delivery_method: o.delivery_method,
      delivery_address: o.delivery_area,
      delivery_area: o.delivery_area,
      delivery_exception: o.delivery_exception,
      courier_id: o.courier_id,
      delivererName,
      hasPickupEvidence: pickupEvidenceOrderIds.has(o.id),
      product: o.product,
      buyer: o.buyer,
      seller: o.seller,
    }
  })

  const myActiveDeliveries = allOrders.filter(
    (o) =>
      o.delivery_status !== 'verified' &&
      (o.courier_id === user.id ||
        (isAdmin &&
          (o.delivery_status === 'dispatched' ||
            o.delivery_status === 'evidence_received' ||
            o.order_status === 'in_transit' ||
            o.order_status === 'arrived')))
  )

  const availablePool = allOrders.filter(
    (o) =>
      o.delivery_status !== 'verified' &&
      !o.courier_id &&
      o.delivery_method !== 'pickup'
  )

  const completedDeliveries = allOrders.filter(
    (o) =>
      o.delivery_status === 'verified' &&
      (isAdmin || o.courier_id === user.id || !o.courier_id)
  )

  const earnings: DeliveryEarningRow[] = (earningEvents || [])
    .filter((ev) => {
      const meta = (ev.metadata || {}) as Record<string, unknown>
      return isAdmin || ev.actor_id === user.id || meta.courier_id === user.id
    })
    .map((ev) => {
      const meta = (ev.metadata || {}) as Record<string, unknown>
      return {
        id: ev.id,
        orderId: String(ev.target_id || meta.order_id || ''),
        orderNumber: String(meta.order_number || String(ev.target_id || '').slice(0, 8)),
        deliveryRef: String(
          meta.delivery_ref ||
            `DL-${String(ev.target_id || '').replace(/-/g, '').slice(0, 6).toUpperCase()}`
        ),
        deliveryFeeTotal: Number(meta.delivery_fee_total || policy.deliveryFeeNaira),
        splitPercent: Number(meta.split_percent || policy.deliveryPartnerSplitPercent),
        earningAmount: Number(meta.earning_amount || 0),
        status: ev.result === 'paid' ? 'paid' : 'payable',
        earnedAt: String(meta.earned_at || ev.created_at),
      }
    })

  const initialOnline = availabilityEvent ? availabilityEvent.result !== 'offline' : true

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      <Navbar />
      <DeliveryHubClient
        userId={user.id}
        delivererName={profile?.full_name || 'Authorized Deliverer'}
        isAdmin={isAdmin}
        initialOnline={initialOnline}
        initialTab={activeTab}
        approvedProofMethod={policy.approvedProofMethod}
        deliveryFeeNaira={policy.deliveryFeeNaira}
        deliveryPartnerSplitPercent={policy.deliveryPartnerSplitPercent}
        myActiveDeliveries={myActiveDeliveries}
        availablePool={availablePool}
        completedDeliveries={completedDeliveries}
        earnings={earnings}
      />
    </div>
  )
}
