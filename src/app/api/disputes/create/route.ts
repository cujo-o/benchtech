import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getAdminDb } from '@/lib/supabase/admin'

function isValidEvidenceUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string' || !raw.trim()) return false
  try {
    const u = new URL(raw.trim())
    return u.protocol === 'https:' || u.protocol === 'http:'
  } catch {
    return false
  }
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json(
        { success: false, error: 'Authentication required' },
        { status: 401 }
      )
    }

    const body = (await request.json().catch(() => ({}))) as {
      orderId?: string
      reason?: string
      description?: string
      requestedRemedy?: string
      evidenceUrl?: string
      evidenceUrls?: string[]
    }

    const orderId = String(body.orderId || '').trim()
    const reason = String(body.reason || '').trim()
    const description = String(body.description || '').trim()
    const requestedRemedy = String(body.requestedRemedy || 'full_refund').trim()

    if (!orderId || !reason || !description) {
      return NextResponse.json(
        { success: false, error: 'Missing required dispute fields' },
        { status: 400 }
      )
    }

    const adminClient = getAdminDb()

    const { data: order, error: orderError } = await adminClient
      .from('orders')
      .select(
        'id, order_number, buyer_id, seller_id, protection_ends_at, payout_status, dispute_status, delivery_status, order_status'
      )
      .eq('id', orderId)
      .single()

    if (orderError || !order) {
      return NextResponse.json(
        { success: false, error: 'Order not found' },
        { status: 404 }
      )
    }

    if (order.buyer_id !== user.id) {
      return NextResponse.json(
        { success: false, error: 'Only the verified buyer can raise a dispute' },
        { status: 403 }
      )
    }

    if (order.payout_status === 'paid' || order.order_status === 'refunded') {
      return NextResponse.json(
        {
          success: false,
          error:
            'This order has already been settled or refunded. Open a Support Ticket if you need further review.',
        },
        { status: 400 }
      )
    }

    if (
      order.protection_ends_at &&
      new Date(order.protection_ends_at) < new Date()
    ) {
      return NextResponse.json(
        {
          success: false,
          error:
            'The buyer protection window for this order has expired. Open a Support Ticket for manual assistance.',
        },
        { status: 400 }
      )
    }

    // Prevent duplicate open disputes on the same order
    const { data: existingDispute } = await adminClient
      .from('disputes')
      .select('id, case_number')
      .eq('order_id', order.id)
      .in('status', [
        'opened',
        'awaiting_buyer_evidence',
        'awaiting_seller_response',
        'under_review',
        'escalated',
      ])
      .limit(1)
      .maybeSingle()

    if (existingDispute) {
      return NextResponse.json(
        {
          success: false,
          error: `An active dispute (${existingDispute.case_number}) is already open for this order.`,
          disputeId: existingDispute.id,
        },
        { status: 409 }
      )
    }

    const responseDeadline = new Date(Date.now() + 48 * 60 * 60 * 1000)
    const caseNumber = `DS-${Math.floor(1000 + Math.random() * 9000)}`

    const { data: dispute, error: disputeError } = await adminClient
      .from('disputes')
      .insert({
        case_number: caseNumber,
        order_id: order.id,
        buyer_id: user.id,
        seller_id: order.seller_id,
        reason,
        description,
        requested_remedy: requestedRemedy,
        status: 'opened',
        seller_response_deadline: responseDeadline.toISOString(),
      })
      .select()
      .single()

    if (disputeError || !dispute) {
      return NextResponse.json(
        { success: false, error: disputeError?.message || 'Failed to create dispute' },
        { status: 500 }
      )
    }

    // Attach validated evidence URLs
    const urlsToAttach: string[] = []
    if (isValidEvidenceUrl(body.evidenceUrl)) {
      urlsToAttach.push(body.evidenceUrl.trim())
    }
    if (Array.isArray(body.evidenceUrls)) {
      for (const u of body.evidenceUrls) {
        if (isValidEvidenceUrl(u) && !urlsToAttach.includes(u.trim())) {
          urlsToAttach.push(u.trim())
        }
      }
    }

    if (urlsToAttach.length > 0) {
      await adminClient.from('dispute_evidence').insert(
        urlsToAttach.slice(0, 6).map((url, idx) => ({
          dispute_id: dispute.id,
          uploader_id: user.id,
          uploader_role: 'buyer',
          evidence_type: 'photo',
          file_url: url,
          caption: `Buyer dispute evidence #${idx + 1}`,
        }))
      )
    }

    // Freeze seller product payout while keeping completed delivery-partner earnings decoupled (Spec §21 & Final Rule)
    await adminClient
      .from('orders')
      .update({
        dispute_status: 'opened',
        payout_status: 'on_hold',
        updated_at: new Date().toISOString(),
      })
      .eq('id', order.id)

    await adminClient.from('audit_events').insert({
      actor_id: user.id,
      action: 'DISPUTE_OPENED',
      target_type: 'order',
      target_id: order.id,
      result: 'on_hold',
      metadata: {
        dispute_id: dispute.id,
        case_number: caseNumber,
        reason,
        requested_remedy: requestedRemedy,
        evidence_count: urlsToAttach.length,
        payout_action: 'PAYOUT_ON_HOLD',
      },
    })

    return NextResponse.json({
      success: true,
      disputeId: dispute.id,
      caseNumber,
    })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Server error'
    return NextResponse.json({ success: false, error: message }, { status: 500 })
  }
}
