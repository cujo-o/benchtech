import { NextResponse } from 'next/server'
import { getRequestUser, getRequestProfile } from '@/lib/supabase/server'
import { getAdminDb } from '@/lib/supabase/admin'
import { sendTransactionalEmail } from '@/lib/notifications/mailer'
import { invalidateAdminSidebarCountsCache } from '@/lib/admin/sidebarCounts'

export const dynamic = 'force-dynamic'

const CATEGORY_LABELS: Record<string, string> = {
  general: 'General Feedback',
  feature_idea: 'Feature Idea',
  bug_report: 'Bug / Issue Report',
  experience: 'Marketplace Experience',
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      category?: string
      rating?: number | null
      message?: string
      senderName?: string
      senderEmail?: string
      source?: string
    }

    const message = String(body.message || '').trim()
    if (message.length < 8) {
      return NextResponse.json(
        { error: 'Please write at least a short message (8+ characters).' },
        { status: 400 }
      )
    }
    if (message.length > 2000) {
      return NextResponse.json(
        { error: 'Feedback message is too long (maximum 2,000 characters).' },
        { status: 400 }
      )
    }

    const rawCategory = String(body.category || 'general').toLowerCase()
    const categoryKey = CATEGORY_LABELS[rawCategory] ? rawCategory : 'general'
    const categoryLabel = CATEGORY_LABELS[categoryKey]

    const rawRating = Number(body.rating || 0)
    const rating =
      Number.isFinite(rawRating) && rawRating >= 1 && rawRating <= 5
        ? Math.round(rawRating)
        : null

    const source =
      body.source === 'seller_support' ? 'seller_support' : 'buyer_support'
    const audienceLabel =
      source === 'seller_support' ? 'Seller Support' : 'Buyer Support'

    const [user, profile] = await Promise.all([
      getRequestUser().catch(() => null),
      getRequestProfile().catch(() => null),
    ])

    const resolvedName =
      String(
        profile?.business_name ||
          profile?.full_name ||
          body.senderName ||
          (user?.email ? user.email.split('@')[0] : '') ||
          'BenchTech Visitor'
      )
        .trim()
        .slice(0, 120)

    const resolvedEmail = String(
      user?.email || profile?.email || body.senderEmail || ''
    )
      .trim()
      .toLowerCase()
      .slice(0, 160)

    const userRoleLabel = user
      ? source === 'seller_support' || profile?.is_seller || profile?.business_name
        ? 'Seller'
        : 'Buyer'
      : 'Guest Visitor'

    const recipients = new Set<string>(['admin@shopbenchtech.com'])
    const extraEmails = (
      process.env.ADMIN_ALERT_EMAIL ||
      process.env.ADMIN_NOTIFICATION_EMAIL ||
      ''
    )
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter((e) => e.includes('@'))
    for (const e of extraEmails) recipients.add(e)

    const starsText = rating ? `${'★'.repeat(rating)}${'☆'.repeat(5 - rating)} (${rating}/5)` : 'Not rated'
    const subject = `[BenchTech Feedback • ${userRoleLabel}] ${categoryLabel}${
      rating ? ` (${rating}/5)` : ''
    }`

    const textBody = [
      `New feedback submitted via BenchTech ${audienceLabel}`,
      '',
      `From: ${resolvedName} (${userRoleLabel})`,
      `Email: ${resolvedEmail || 'Not provided'}`,
      `Category: ${categoryLabel}`,
      `Rating: ${starsText}`,
      `Submitted: ${new Date().toLocaleString('en-NG')}`,
      '',
      'Message:',
      message,
    ].join('\n')

    const htmlBody = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; color: #0f172a; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden;">
        <div style="background: #0f172a; color: #ffffff; padding: 20px 24px;">
          <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: #60a5fa; font-weight: 700;">BenchTech ${escapeHtml(audienceLabel)}</div>
          <h2 style="margin: 6px 0 0; font-size: 18px; font-weight: 800;">New User Feedback Received</h2>
        </div>
        <div style="padding: 24px; font-size: 14px; line-height: 1.6;">
          <table style="width: 100%; border-collapse: collapse; font-size: 13px; margin-bottom: 18px;">
            <tr><td style="padding: 5px 0; color: #64748b; width: 120px;">From</td><td style="padding: 5px 0; font-weight: 700;">${escapeHtml(resolvedName)} (${escapeHtml(userRoleLabel)})</td></tr>
            <tr><td style="padding: 5px 0; color: #64748b;">Email</td><td style="padding: 5px 0;">${escapeHtml(resolvedEmail || 'Not provided')}</td></tr>
            <tr><td style="padding: 5px 0; color: #64748b;">Category</td><td style="padding: 5px 0; font-weight: 600;">${escapeHtml(categoryLabel)}</td></tr>
            <tr><td style="padding: 5px 0; color: #64748b;">Rating</td><td style="padding: 5px 0; color: #d97706; font-weight: 700;">${escapeHtml(starsText)}</td></tr>
          </table>
          <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 14px 16px; white-space: pre-wrap; color: #1e293b;">${escapeHtml(message)}</div>
        </div>
      </div>
    `

    const mailRes = await sendTransactionalEmail({
      to: Array.from(recipients),
      subject,
      html: htmlBody,
      text: textBody,
      fromName: 'BenchTech Feedback',
      replyTo: resolvedEmail && resolvedEmail.includes('@') ? resolvedEmail : undefined,
    })

    // Persist append-only audit log AND an Admin Support Desk entry so feedback is
    // always visible in Admin Console immediately alongside email delivery
    try {
      const adminDb = getAdminDb()
      const nowIso = new Date().toISOString()
      await Promise.all([
        adminDb.from('audit_events').insert({
          actor_id: user?.id || null,
          action: 'user_feedback_submitted',
          target_type: 'feedback',
          target_id: source,
          result: mailRes.delivered ? 'emailed' : 'logged',
          metadata: {
            source,
            role: userRoleLabel,
            sender_name: resolvedName,
            sender_email: resolvedEmail || null,
            category: categoryKey,
            rating,
            message,
            email_provider: mailRes.provider,
            email_delivered: mailRes.delivered,
            email_error: mailRes.error || null,
            submitted_at: nowIso,
          },
        }),
        adminDb.from('support_tickets').insert({
          ticket_number: `FB-${Date.now().toString(36).toUpperCase().slice(-6)}`,
          user_id: user?.id || null,
          customer_name: resolvedName,
          customer_email: resolvedEmail || null,
          category: 'feedback',
          queue: 'general_support',
          priority: 'P3',
          status: 'open',
          subject: `[Feedback • ${userRoleLabel}] ${categoryLabel}${
            rating ? ` (${rating}/5)` : ''
          }`,
          summary: message,
          next_action: resolvedEmail
            ? `Review user feedback and reply to ${resolvedEmail} if needed.`
            : 'Review user feedback.',
          escalated_to_human: false,
          created_at: nowIso,
          updated_at: nowIso,
        }),
      ])
      invalidateAdminSidebarCountsCache()
    } catch {}

    return NextResponse.json({
      ok: true,
      delivered: mailRes.delivered,
      message: 'Thank you! Your feedback has been sent to our team.',
    })
  } catch (err: unknown) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Unable to send feedback right now. Please try again.',
      },
      { status: 500 }
    )
  }
}
