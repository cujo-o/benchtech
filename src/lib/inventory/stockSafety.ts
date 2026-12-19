import { getAdminDb } from '@/lib/supabase/admin'
import { resolveOrderItemsForOrder } from '@/lib/orders/resolveOrderItems'

/**
 * Re-reads live stock_quantity right before deducting during settlement.
 * Flags any last-unit concurrent oversell in audit_events so Ops/Admin can intervene immediately.
 */
export async function deductOrderInventoryStock(params: {
  orderId: string
  orderNumber: string
  buyerId: string
  items: Array<{ id: string; title: string; quantity: number }>
}) {
  const adminDb = getAdminDb()
  const now = new Date().toISOString()

  for (const item of params.items) {
    const qty = Math.max(1, Math.floor(Number(item.quantity || 1)))
    const { data: liveProd } = await adminDb
      .from('products')
      .select('id, title, status, specs')
      .eq('id', item.id)
      .maybeSingle()

    if (!liveProd) continue

    const existingSpecs = (liveProd.specs || {}) as Record<string, unknown>
    const currentStock = Math.max(0, Number(existingSpecs.stock_quantity ?? 1))
    const oversold = currentStock < qty
    const nextStock = Math.max(0, currentStock - qty)

    await adminDb
      .from('products')
      .update({
        specs: {
          ...existingSpecs,
          stock_quantity: nextStock,
          last_stock_change_at: now,
          last_stock_change_source: `order:${params.orderNumber}`,
        },
        ...(nextStock === 0 ? { status: 'sold' } : {}),
        updated_at: now,
      })
      .eq('id', item.id)

    try {
      await adminDb.from('audit_events').insert({
        actor_id: params.buyerId,
        action: oversold ? 'inventory_oversell_flagged' : 'inventory_stock_deducted',
        target_type: 'product',
        target_id: item.id,
        result: oversold ? 'oversold_review' : 'deducted',
        metadata: {
          order_id: params.orderId,
          order_number: params.orderNumber,
          product_title: liveProd.title || item.title,
          previous_stock: currentStock,
          requested_qty: qty,
          next_stock: nextStock,
          oversold,
          changed_at: now,
        },
      })
    } catch {}
  }
}

/**
 * Restores product stock_quantity when an unshipped order is cancelled or fully refunded.
 * Idempotent per order via `inventory_stock_restored` audit marker.
 */
export async function restoreOrderInventoryStock(params: {
  orderId: string
  actorId: string
  reason: string
}) {
  const adminDb = getAdminDb()
  const now = new Date().toISOString()

  // Prevent double stock restoration for the same order
  const { data: alreadyRestored } = await adminDb
    .from('audit_events')
    .select('id')
    .eq('action', 'inventory_stock_restored')
    .eq('target_id', params.orderId)
    .maybeSingle()

  if (alreadyRestored) return

  const [{ data: order }, { data: checkoutAudit }] = await Promise.all([
    adminDb
      .from('orders')
      .select('id, order_number, product_id, amount, total_amount, product:products(id, title, price, specs, status)')
      .eq('id', params.orderId)
      .maybeSingle(),
    adminDb
      .from('audit_events')
      .select('metadata')
      .eq('action', 'order_checkout_completed')
      .eq('target_id', params.orderId)
      .maybeSingle(),
  ])

  if (!order) return

  const auditItems = Array.isArray((checkoutAudit?.metadata as Record<string, unknown> | null)?.items)
    ? ((checkoutAudit?.metadata as Record<string, unknown>).items as Array<Record<string, unknown>>)
    : undefined

  const resolvedItems = resolveOrderItemsForOrder({
    order,
    auditItems,
    allCatalogProducts: [],
  })

  const itemsToRestore =
    resolvedItems.length > 0
      ? resolvedItems.map((it) => ({
          id: it.id,
          title: it.title,
          quantity: Math.max(1, Number(it.quantity || 1)),
        }))
      : order.product_id
      ? [{ id: String(order.product_id), title: 'Hardware Item', quantity: 1 }]
      : []

  const restoredLog: Array<{ product_id: string; restored_qty: number; next_stock: number }> = []

  for (const item of itemsToRestore) {
    if (!item.id) continue
    const { data: liveProd } = await adminDb
      .from('products')
      .select('id, status, specs')
      .eq('id', item.id)
      .maybeSingle()

    if (!liveProd) continue

    const existingSpecs = (liveProd.specs || {}) as Record<string, unknown>
    const currentStock = Math.max(0, Number(existingSpecs.stock_quantity ?? 0))
    const nextStock = currentStock + item.quantity

    await adminDb
      .from('products')
      .update({
        specs: {
          ...existingSpecs,
          stock_quantity: nextStock,
          last_stock_change_at: now,
          last_stock_change_source: `restore:${params.reason}`,
        },
        // Only re-publish if it had been auto-marked sold (never override admin-hidden listings)
        ...(liveProd.status === 'sold' ? { status: 'published' } : {}),
        updated_at: now,
      })
      .eq('id', item.id)

    restoredLog.push({
      product_id: item.id,
      restored_qty: item.quantity,
      next_stock: nextStock,
    })
  }

  if (restoredLog.length > 0) {
    try {
      await adminDb.from('audit_events').insert({
        actor_id: params.actorId,
        action: 'inventory_stock_restored',
        target_type: 'order',
        target_id: params.orderId,
        result: 'restored',
        metadata: {
          reason: params.reason,
          items: restoredLog,
          restored_at: now,
        },
      })
    } catch {}
  }
}
