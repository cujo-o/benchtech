import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getAdminDb } from '@/lib/supabase/admin'
import { SellerEnquiriesClient } from './SellerEnquiriesClient'

export const dynamic = 'force-dynamic'

function normalizeCategorySlug(raw: unknown): string {
  const s = String(raw || '').toLowerCase().trim()
  if (!s) return 'other'
  if (s.includes('phone') || s.includes('iphone') || s.includes('samsung')) return 'phones'
  if (s.includes('laptop') || s.includes('macbook') || s.includes('pc')) return 'laptops'
  if (s.includes('network') || s.includes('router') || s.includes('starlink') || s.includes('wifi'))
    return 'networking'
  if (s.includes('gam') || s.includes('console') || s.includes('ps5') || s.includes('xbox'))
    return 'gaming'
  if (s.includes('monitor') || s.includes('display')) return 'monitors'
  if (s.includes('tablet') || s.includes('ipad')) return 'tablets'
  if (s.includes('accessor') || s.includes('audio') || s.includes('headphone'))
    return 'accessories'
  if (s.includes('component') || s.includes('gpu') || s.includes('ssd') || s.includes('part'))
    return 'components'
  if (s.includes('camera') || s.includes('lens')) return 'cameras'
  return s
}

export default async function SellerEnquiriesPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/login?next=/seller/enquiries')

  const adminDb = getAdminDb()

  const [
    { data: enquiries },
    { data: requestEvents },
    { data: responseEvents },
    { data: replyEvents },
    { data: sellerProducts },
    { data: prefEvent },
  ] = await Promise.all([
    adminDb
      .from('enquiries')
      .select('*, product:products(id, title, price)')
      .eq('seller_id', user.id)
      .order('created_at', { ascending: false }),
    adminDb
      .from('audit_events')
      .select('*')
      .eq('action', 'buyer_device_request')
      .neq('result', 'closed')
      .order('created_at', { ascending: false })
      .limit(60),
    adminDb
      .from('audit_events')
      .select('*')
      .eq('action', 'seller_fulfilled_device_request')
      .order('created_at', { ascending: false }),
    adminDb
      .from('audit_events')
      .select('*')
      .eq('action', 'seller_replied_product_enquiry')
      .eq('actor_id', user.id),
    adminDb
      .from('products')
      .select('id, title, price, category')
      .eq('seller_id', user.id)
      .eq('status', 'published')
      .order('created_at', { ascending: false }),
    adminDb
      .from('audit_events')
      .select('metadata')
      .eq('action', 'seller_request_category_prefs')
      .eq('actor_id', user.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ])

  const responseMap = new Map<string, any[]>()
  for (const r of responseEvents || []) {
    const reqId = r.target_id || r.metadata?.request_id
    if (reqId) {
      const list = responseMap.get(reqId) || []
      list.push(r.metadata)
      responseMap.set(reqId, list)
    }
  }

  // Derive seller's active inventory categories automatically
  const inventoryCategories = Array.from(
    new Set((sellerProducts || []).map((p) => normalizeCategorySlug(p.category)))
  ).filter((c) => c !== 'other')

  const prefMeta = (prefEvent?.metadata || null) as {
    enabled_categories?: string[]
    include_all?: boolean
  } | null

  const hasCustomPrefs = Boolean(prefMeta)
  const includeAllCategories = prefMeta
    ? Boolean(prefMeta.include_all)
    : inventoryCategories.length === 0
  const enabledCategories = prefMeta
    ? Array.isArray(prefMeta.enabled_categories)
      ? prefMeta.enabled_categories.map(normalizeCategorySlug)
      : []
    : inventoryCategories

  const enabledSet = new Set(enabledCategories)

  const allDeviceRequests = (requestEvents || []).map((ev: any) => {
    const normalizedCat = normalizeCategorySlug(ev.metadata?.category)
    return {
      id: ev.id,
      buyer_id: ev.actor_id || ev.metadata?.buyer_id,
      buyer_name: ev.metadata?.buyer_name || 'Abuja Buyer',
      title: ev.metadata?.title || 'Hardware Request',
      category: ev.metadata?.category || 'hardware',
      categorySlug: normalizedCat,
      condition: ev.metadata?.condition || 'any',
      budget: ev.metadata?.budget || 0,
      preferred_district: ev.metadata?.preferred_district || 'Abuja',
      specs_notes: ev.metadata?.specs_notes || '',
      created_at: ev.created_at,
      responses: responseMap.get(ev.id) || [],
    }
  })

  // Category-based inquiry matching (Item 9):
  // Sellers only receive requests matching their opted-in / active inventory categories
  // unless they explicitly opt into all categories (sourcing on request).
  const matchedDeviceRequests = includeAllCategories
    ? allDeviceRequests
    : allDeviceRequests.filter((req) => {
        const alreadyResponded = (req.responses || []).some(
          (r: any) => r.seller_id === user.id
        )
        return alreadyResponded || enabledSet.has(req.categorySlug)
      })

  const filteredOutCount = Math.max(
    0,
    allDeviceRequests.length - matchedDeviceRequests.length
  )

  const replyMap = new Map<string, string>()
  for (const rep of replyEvents || []) {
    if (rep.target_id && rep.metadata?.reply_text) {
      replyMap.set(rep.target_id, rep.metadata.reply_text)
    }
  }

  const hydratedEnquiries = (enquiries || []).map((e: any) => ({
    ...e,
    seller_reply: replyMap.get(e.id) || null,
  }))

  return (
    <SellerEnquiriesClient
      sellerId={user.id}
      enquiries={hydratedEnquiries}
      deviceRequests={matchedDeviceRequests}
      filteredOutCount={filteredOutCount}
      sellerProducts={sellerProducts || []}
      inventoryCategories={inventoryCategories}
      initialEnabledCategories={enabledCategories}
      initialIncludeAll={includeAllCategories}
      hasCustomPrefs={hasCustomPrefs}
    />
  )
}
