import { NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getAdminDb, isAdminProfile } from '@/lib/supabase/admin'
import { sendOrderStatusNotificationEmail } from '@/lib/notifications/orderEmail'

export async function POST(request: Request) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized' },
        { status: 401 }
      )
    }

    let disputeId: string | null = null
    let message: string | null = null

    const contentType = request.headers.get('content-type') || ''
    if (contentType.includes('application/json')) {
      const body = await request.json()
      disputeId = body.disputeId
      message = body.message
    } else {
      const formData = await request.formData()
      disputeId = formData.get('disputeId') as string
      message = formData.get('message') as string
    }

    if (!disputeId || !message?.trim()) {
      return NextResponse.json(
        { success: false, error: 'Dispute ID and message are required' },
        { status: 400 }
      )
    }

    const adminClient = getAdminDb()

    const { data: dispute } = await adminClient
      .from('disputes')
      .select('id, case_number, order_id, buyer_id, seller_id, status')
      .eq('id', disputeId)
      .maybeSingle()

    if (!dispute) {
      return NextResponse.json(
        { success: false, error: 'Dispute case not found' },
        { status: 404 }
      )
    }

    if (dispute.status === 'resolved' || dispute.status === 'closed') {
      return NextResponse.json(
        { success: false, error: 'This dispute case is already closed.' },
        { status: 400 }
      )
    }

    const { data: profile } = await adminClient
      .from('profiles')
      .select('role, roles, is_admin')
      .eq('id', user.id)
      .maybeSingle()

    const isAdmin = isAdminProfile(profile)
    if (
      dispute.buyer_id !== user.id &&
      dispute.seller_id !== user.id &&
      !isAdmin
    ) {
      return NextResponse.json(
        { success: false, error: 'Forbidden' },
        { status: 403 }
      )
    }

    const { error: msgError } = await adminClient.from('dispute_messages').insert({
      dispute_id: disputeId,
      sender_id: user.id,
      message: message.trim().slice(0, 2000),
    })

    if (msgError) {
      return NextResponse.json(
        { success: false, error: msgError.message },
        { status: 500 }
      )
    }

    if (dispute.seller_id === user.id && dispute.status !== 'under_review') {
      await adminClient
        .from('disputes')
        .update({ status: 'under_review', updated_at: new Date().toISOString() })
        .eq('id', disputeId)
    }

    const notifyRecipientId =
      user.id === dispute.seller_id
        ? dispute.buyer_id
        : user.id === dispute.buyer_id
        ? dispute.seller_id
        : null
    const senderLabel =
      user.id === dispute.seller_id
        ? 'The seller'
        : user.id === dispute.buyer_id
        ? 'The buyer'
        : 'BenchTech Arbitration'

    if (notifyRecipientId) {
      const caseRef = dispute.case_number || disputeId.slice(0, 8)
      await sendOrderStatusNotificationEmail({
        recipientUserId: notifyRecipientId,
        orderId: dispute.order_id,
        orderNumber: caseRef,
        event: 'dispute_response_buyer',
        subject: `New Update on Dispute Case ${caseRef}`,
        headline: `${senderLabel} Responded on Case ${caseRef}`,
        summary: `${senderLabel} posted a new response in your dispute thread. Open the case to review the message and add any supporting evidence.`,
        ctaPath: `/disputes/${disputeId}`,
        ctaLabel: 'Open Dispute Case',
        details: [{ label: 'Case Number', value: caseRef }],
      })
    }

    revalidatePath(`/disputes/${disputeId}`)

    if (!contentType.includes('application/json')) {
      return NextResponse.redirect(
        new URL(`/disputes/${disputeId}`, request.url),
        303
      )
    }

    return NextResponse.json({ success: true })
  } catch (err: unknown) {
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : 'Failed to post message.',
      },
      { status: 500 }
    )
  }
}
