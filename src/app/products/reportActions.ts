'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getAdminDb } from '@/lib/supabase/admin'

const VALID_REPORT_REASONS = new Set([
  'counterfeit_or_fake',
  'stolen_or_locked',
  'misleading_specs_or_condition',
  'inflated_or_fake_discount',
  'off_platform_scam',
  'prohibited_or_duplicate',
])

export async function reportSuspiciousListingAction(input: {
  productId: string
  reason: string
  details: string
}): Promise<{ ok: boolean; error?: string; ticketNumber?: string }> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { ok: false, error: 'Please sign in to report a listing.' }
  }

  const productId = String(input.productId || '').trim()
  const reason = String(input.reason || '').trim()
  const details = String(input.details || '').trim()

  if (!productId || !VALID_REPORT_REASONS.has(reason)) {
    return { ok: false, error: 'Please choose a valid report reason.' }
  }
  if (details.length < 10) {
    return {
      ok: false,
      error: 'Please share at least a brief description (10+ characters) so our Trust & Safety team can investigate.',
    }
  }

  const adminDb = getAdminDb()

  const [{ data: product }, { data: reporter }] = await Promise.all([
    adminDb
      .from('products')
      .select('id, title, seller_id, price')
      .eq('id', productId)
      .maybeSingle(),
    adminDb
      .from('profiles')
      .select('full_name, email, phone')
      .eq('id', user.id)
      .maybeSingle(),
  ])

  if (!product) {
    return { ok: false, error: 'Listing not found.' }
  }

  // Prevent duplicate spam reports from the same user on the same product within 24h
  const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
  const { data: recentReport } = await adminDb
    .from('audit_events')
    .select('id')
    .eq('actor_id', user.id)
    .eq('action', 'buyer_reported_listing')
    .eq('target_id', productId)
    .gte('created_at', since24h)
    .maybeSingle()

  if (recentReport) {
    return {
      ok: false,
      error: 'You have already reported this listing recently. Our Trust & Safety team is reviewing it.',
    }
  }

  const now = new Date().toISOString()
  const ticketNumber = `RPT-${Date.now().toString(36).toUpperCase().slice(-6)}`
  const reasonLabel = reason.replace(/_/g, ' ')

  await adminDb.from('audit_events').insert({
    actor_id: user.id,
    action: 'buyer_reported_listing',
    target_type: 'product',
    target_id: productId,
    result: 'flagged',
    metadata: {
      ticket_number: ticketNumber,
      product_id: productId,
      product_title: product.title,
      seller_id: product.seller_id,
      reason,
      details: details.slice(0, 800),
      reported_at: now,
    },
  })

  try {
    await adminDb.from('support_tickets').insert({
      ticket_number: ticketNumber,
      user_id: user.id,
      customer_name: reporter?.full_name || user.email?.split('@')[0] || 'Buyer',
      customer_email: reporter?.email || user.email || null,
      customer_phone: reporter?.phone || null,
      category: 'trust_safety',
      queue: 'trust_safety',
      priority: 'P1',
      status: 'open',
      subject: `Suspicious Listing Report (${reasonLabel}): ${product.title}`,
      summary: `Product ID: ${productId} | Seller ID: ${product.seller_id}\nReason: ${reasonLabel}\nDetails: ${details.slice(0, 800)}`,
      next_action: `Inspect listing /products/${productId} and review seller compliance.`,
      escalated_to_human: true,
      created_at: now,
      updated_at: now,
    })
  } catch {}

  revalidatePath('/admin/support-desk')
  revalidatePath('/admin/risk')

  return { ok: true, ticketNumber }
}
