import { NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getAdminDb } from '@/lib/supabase/admin'

export async function POST(request: Request) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
    }

    const body = (await request.json().catch(() => ({}))) as {
      disputeId?: string
      reason?: string
    }

    const disputeId = String(body.disputeId || '').trim()
    const reason = String(body.reason || '').trim()

    if (!disputeId || reason.length < 15) {
      return NextResponse.json(
        { error: 'Please explain the basis for your appeal (at least 15 characters).' },
        { status: 400 }
      )
    }

    const adminDb = getAdminDb()
    const { data: dispute } = await adminDb
      .from('disputes')
      .select('id, case_number, order_id, buyer_id, seller_id, status, resolved_at, resolution')
      .eq('id', disputeId)
      .maybeSingle()

    if (!dispute) {
      return NextResponse.json({ error: 'Dispute case not found.' }, { status: 404 })
    }

    const isBuyer = dispute.buyer_id === user.id
    const isSeller = dispute.seller_id === user.id
    if (!isBuyer && !isSeller) {
      return NextResponse.json(
        { error: 'Only the buyer or seller on this order can request an appeal.' },
        { status: 403 }
      )
    }

    if (dispute.status !== 'resolved' && dispute.status !== 'closed') {
      return NextResponse.json(
        { error: 'Appeals can only be requested after an initial decision is recorded.' },
        { status: 400 }
      )
    }

    // Enforce 7-day appeal window from resolved_at
    if (dispute.resolved_at) {
      const elapsedMs = Date.now() - new Date(dispute.resolved_at).getTime()
      if (elapsedMs > 7 * 24 * 60 * 60 * 1000) {
        return NextResponse.json(
          { error: 'The 7-day appeal window for this decision has expired.' },
          { status: 400 }
        )
      }
    }

    // Prevent duplicate appeals by the same party
    const { data: existingAppeal } = await adminDb
      .from('audit_events')
      .select('id')
      .eq('action', 'dispute_appeal_requested')
      .eq('target_id', disputeId)
      .eq('actor_id', user.id)
      .maybeSingle()

    if (existingAppeal) {
      return NextResponse.json(
        { error: 'You have already submitted an appeal for this case.' },
        { status: 409 }
      )
    }

    const now = new Date().toISOString()
    const partyRole = isBuyer ? 'buyer' : 'seller'

    await adminDb
      .from('disputes')
      .update({
        status: 'escalated',
        updated_at: now,
      })
      .eq('id', disputeId)

    await adminDb
      .from('orders')
      .update({
        dispute_status: 'escalated',
        updated_at: now,
      })
      .eq('id', dispute.order_id)

    await adminDb.from('dispute_messages').insert({
      dispute_id: disputeId,
      sender_id: user.id,
      message: `[FORMAL APPEAL — ${partyRole.toUpperCase()}]: ${reason.slice(0, 1000)}`,
    })

    await adminDb.from('audit_events').insert({
      actor_id: user.id,
      action: 'dispute_appeal_requested',
      target_type: 'dispute',
      target_id: disputeId,
      result: 'escalated',
      metadata: {
        case_number: dispute.case_number,
        order_id: dispute.order_id,
        party: partyRole,
        prior_resolution: dispute.resolution || null,
        reason: reason.slice(0, 1000),
        requested_at: now,
      },
    })

    try {
      await adminDb.from('support_tickets').insert({
        ticket_number: `APL-${Date.now().toString(36).toUpperCase().slice(-6)}`,
        user_id: user.id,
        order_id: dispute.order_id,
        category: 'returns_refunds',
        queue: 'payments_disputes',
        priority: 'P1',
        status: 'open',
        subject: `Dispute Appeal (${dispute.case_number}) by ${partyRole}`,
        summary: `Prior resolution: ${dispute.resolution || 'recorded'}.\nAppeal grounds: ${reason.slice(0, 800)}`,
        next_action: `Review full evidence chain at /disputes/${disputeId}`,
        escalated_to_human: true,
        created_at: now,
        updated_at: now,
      })
    } catch {}

    revalidatePath(`/disputes/${disputeId}`)
    revalidatePath('/admin/disputes')
    revalidatePath(`/admin/orders/${dispute.order_id}`)

    return NextResponse.json({ ok: true })
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Appeal submission failed.' },
      { status: 500 }
    )
  }
}
