import { getAdminDb } from '@/lib/supabase/admin'
import { sendTransactionalEmail } from '@/lib/notifications/mailer'

export type OrderEmailEvent =
  | 'seller_confirmed'
  | 'unable_to_fulfil'
  | 'dispatched'
  | 'delivery_verified_buyer'
  | 'delivery_verified_seller'
  | 'payment_confirmed_seller'
  | 'payout_released_seller'
  | 'dispute_opened_seller'
  | 'dispute_opened_buyer'
  | 'dispute_response_buyer'
  | 'dispute_resolved'
  | 'tier_updated_seller'

export interface OrderStatusEmailParams {
  recipientUserId: string
  orderId: string
  orderNumber: string
  event: OrderEmailEvent
  subject: string
  headline: string
  summary: string
  ctaPath?: string
  ctaLabel?: string
  details?: Array<{ label: string; value: string }>
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

async function resolveUserEmail(userId: string): Promise<string | null> {
  if (!userId) return null
  try {
    const adminDb = getAdminDb()
    const { data: profile } = await adminDb
      .from('profiles')
      .select('email')
      .eq('id', userId)
      .maybeSingle()

    if (profile?.email && profile.email.includes('@')) {
      return profile.email.trim().toLowerCase()
    }

    const { data: authUser } = await adminDb.auth.admin.getUserById(userId)
    const email = authUser?.user?.email?.trim().toLowerCase()
    if (email && email.includes('@')) return email
  } catch {
    // Non-blocking lookup
  }
  return null
}

/**
 * Non-blocking transactional order lifecycle email notification.
 * Sends via Zoho Mail SMTP (admin@shopbenchtech.com) when SMTP_PASS is configured,
 * with Resend/Brevo fallbacks, logs delivery status to audit_events, and never throws.
 */
export async function sendOrderStatusNotificationEmail(
  params: OrderStatusEmailParams
): Promise<{ delivered: boolean; provider: string; recipient?: string }> {
  try {
    const recipient = await resolveUserEmail(params.recipientUserId)
    const adminDb = getAdminDb()
    const siteUrl = (
      process.env.NEXT_PUBLIC_SITE_URL || 'https://shopbenchtech.com'
    ).replace(/\/$/, '')
    const actionUrl = `${siteUrl}${params.ctaPath || `/orders/${params.orderId}`}`
    const ctaLabel = params.ctaLabel || 'View Order Details'
    const details = params.details || []

    const textLines = [
      params.headline,
      '',
      params.summary,
      '',
      `Order Reference: ${params.orderNumber}`,
      ...details.map((d) => `${d.label}: ${d.value}`),
      '',
      `${ctaLabel}: ${actionUrl}`,
      '',
      'BenchTech Abuja — Protected Tech Marketplace',
    ]
    const textBody = textLines.join('\n')

    const detailsRows = [
      `<tr><td style="padding:6px 0;color:#64748b;">Order Reference</td><td style="padding:6px 0;font-weight:700;">${escapeHtml(params.orderNumber)}</td></tr>`,
      ...details.map(
        (d) =>
          `<tr><td style="padding:6px 0;color:#64748b;">${escapeHtml(d.label)}</td><td style="padding:6px 0;font-weight:600;">${escapeHtml(d.value)}</td></tr>`
      ),
    ].join('')

    const htmlBody = `
      <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:600px;margin:0 auto;color:#0f172a;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;">
        <div style="background:#0f172a;color:#ffffff;padding:20px 24px;">
          <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.08em;color:#60a5fa;font-weight:700;">BenchTech Order Update</div>
          <h2 style="margin:6px 0 0;font-size:18px;font-weight:800;">${escapeHtml(params.headline)}</h2>
        </div>
        <div style="padding:24px;font-size:14px;line-height:1.6;">
          <p style="margin-top:0;">${escapeHtml(params.summary)}</p>
          <table style="width:100%;border-collapse:collapse;font-size:13px;margin:16px 0;">
            ${detailsRows}
          </table>
          <div style="margin-top:22px;">
            <a href="${actionUrl}" style="display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:10px;font-size:13px;">${escapeHtml(ctaLabel)} &rarr;</a>
          </div>
        </div>
      </div>
    `

    const sendRes = recipient
      ? await sendTransactionalEmail({
          to: [recipient],
          subject: params.subject,
          html: htmlBody,
          text: textBody,
          fromName: 'BenchTech Orders',
        })
      : { delivered: false, provider: 'none' as const, error: 'Recipient email unavailable' }

    try {
      await adminDb.from('audit_events').insert({
        actor_id: params.recipientUserId,
        action: 'order_status_email_notification',
        target_type: 'order',
        target_id: params.orderId,
        result: sendRes.delivered ? 'sent' : 'queued_console_only',
        metadata: {
          event: params.event,
          order_number: params.orderNumber,
          provider: sendRes.provider,
          recipient_found: Boolean(recipient),
          delivery_error: sendRes.error || null,
        },
      })
    } catch {
      // Non-blocking audit log
    }

    return {
      delivered: sendRes.delivered,
      provider: sendRes.provider,
      recipient: recipient || undefined,
    }
  } catch {
    return { delivered: false, provider: 'none' }
  }
}
