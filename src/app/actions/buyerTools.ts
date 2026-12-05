'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getAdminDb } from '@/lib/supabase/admin'

export async function createPriceAlertAction(input: {
  productId: string
  targetPrice: number
}): Promise<{ ok: boolean; error?: string }> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) return { ok: false, error: 'Please sign in to set price alerts.' }

  const productId = String(input.productId || '').trim()
  const targetPrice = Math.round(Number(input.targetPrice || 0))
  if (!productId || targetPrice < 1000) {
    return {
      ok: false,
      error: 'Select a product and enter a valid target price (at least ₦1,000).',
    }
  }

  const adminDb = getAdminDb()
  const { data: product } = await adminDb
    .from('products')
    .select('id, title, price, status')
    .eq('id', productId)
    .eq('status', 'published')
    .maybeSingle()

  if (!product) {
    return { ok: false, error: 'Product not found in active catalog.' }
  }

  await adminDb.from('audit_events').insert({
    actor_id: user.id,
    action: 'buyer_price_alert',
    target_type: 'product',
    target_id: product.id,
    result: 'active',
    metadata: {
      product_id: product.id,
      product_title: product.title,
      initial_price: Number(product.price || 0),
      target_price: targetPrice,
      created_at: new Date().toISOString(),
    },
  })

  revalidatePath('/price-alerts')
  return { ok: true }
}

export async function deletePriceAlertAction(
  alertId: string
): Promise<{ ok: boolean; error?: string }> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) return { ok: false, error: 'Unauthorized' }

  const adminDb = getAdminDb()
  await adminDb
    .from('audit_events')
    .update({ result: 'deleted' })
    .eq('id', alertId)
    .eq('actor_id', user.id)
    .eq('action', 'buyer_price_alert')

  revalidatePath('/price-alerts')
  return { ok: true }
}
