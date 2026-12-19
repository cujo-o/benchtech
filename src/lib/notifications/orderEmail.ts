import { getAdminDb } from '@/lib/supabase/admin'

export type OrderEmailEvent =
  | 'seller_confirmed'
  | 'unable_to_fulfil'
  | 'dispatched'
  | 'delivery_verified_buyer'
  | 'delivery_verified_seller'
  | 'payment_confirmed_seller'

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
 * Uses Resend (RESEND_API_KEY) or Brevo (BREVO_API_KEY) when configured,
 * logs delivery status to audit_events, and never throws or blocks order flows.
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

    let delivered = false
    let provider = 'none'
    let deliveryError: string | undefined

    const resendKey = (process.env.RESEND_API_KEY || '').trim()
    const brevoKey = (process.env.BREVO_API_KEY || '').trim()
    const fromAddress = (
      process.env.EMAIL_FROM ||
      process.env.RESEND_FROM_EMAIL ||
      'BenchTech Orders <onboarding@resend.dev>'
    ).trim()

    if (recipient && resendKey) {
      provider = 'resend'
      try {
        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resendKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: fromAddress,
            to: [recipient],
            subject: params.subject,
            html: htmlBody,
            text: textBody,
          }),
          signal: AbortSignal.timeout(5000),
        })
        if (res.ok) {
          delivered = true
        } else {
          deliveryError = `Resend HTTP ${res.status}`
        }
      } catch (err: unknown) {
        deliveryError = err instanceof Error ? err.message : 'Resend error'
      }
    } else if (recipient && brevoKey) {
      provider = 'brevo'
      try {
        const senderEmail =
          fromAddress.match(/<([^>]+)>/)?.[1] || 'orders@shopbenchtech.com'
        const res = await fetch('https://api.brevo.com/v3/smtp/email', {
          method: 'POST',
          headers: {
            'api-key': brevoKey,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            sender: { name: 'BenchTech Orders', email: senderEmail },
            to: [{ email: recipient }],
            subject: params.subject,
            htmlContent: htmlBody,
            textContent: textBody,
          }),
          signal: AbortSignal.timeout(5000),
        })
        if (res.ok) {
          delivered = true
        } else {
          deliveryError = `Brevo HTTP ${res.status}`
        }
      } catch (err: unknown) {
        deliveryError = err instanceof Error ? err.message : 'Brevo error'
      }
    }

    try {
      await adminDb.from('audit_events').insert({
        actor_id: params.recipientUserId,
        action: 'order_status_email_notification',
        target_type: 'order',
        target_id: params.orderId,
        result: delivered ? 'sent' : 'queued_console_only',
        metadata: {
          event: params.event,
          order_number: params.orderNumber,
          provider,
          recipient_found: Boolean(recipient),
          delivery_error: deliveryError || null,
        },
      })
    } catch {
      // Non-blocking audit log
    }

    return { delivered, provider, recipient: recipient || undefined }
  } catch {
    return { delivered: false, provider: 'none' }
  }
}
