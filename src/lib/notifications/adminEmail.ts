import { getAdminDb } from '@/lib/supabase/admin'
import { sendTransactionalEmail } from '@/lib/notifications/mailer'

export interface AdminManualVerificationAlertParams {
  sellerId: string
  sellerType: 'individual' | 'business'
  displayName: string
  legalName: string
  email: string
  phone: string
  bankName: string
  accountNumber: string
  accountHolderName: string
  flags: string[]
  reason: string
}

async function resolveAdminRecipientEmails(): Promise<string[]> {
  const recipients = new Set<string>(['admin@shopbenchtech.com'])

  const envList = (process.env.ADMIN_ALERT_EMAIL || process.env.ADMIN_NOTIFICATION_EMAIL || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter((e) => e.includes('@'))
  for (const e of envList) recipients.add(e)

  try {
    const adminDb = getAdminDb()
    const [{ data: adminProfiles }, { data: authUsersData }] = await Promise.all([
      adminDb
        .from('profiles')
        .select('id, email, role, is_admin, roles')
        .or('is_admin.eq.true,role.eq.admin'),
      adminDb.auth.admin.listUsers({ page: 1, perPage: 500 }),
    ])

    const authEmailMap = new Map<string, string>()
    for (const u of authUsersData?.users || []) {
      if (u.id && u.email) authEmailMap.set(u.id, u.email.trim().toLowerCase())
    }

    for (const p of adminProfiles || []) {
      const email = (p.email || authEmailMap.get(p.id) || '').trim().toLowerCase()
      if (email && email.includes('@')) recipients.add(email)
    }
  } catch (err) {
    console.error('Failed to resolve admin alert emails:', err)
  }

  return Array.from(recipients)
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/**
 * Dispatches an admin email notification when an extreme/high-risk seller verification
 * case requires manual review, and also logs an urgent escalation in the Admin Console.
 */
export async function notifyAdminsOfManualVerificationReview(
  params: AdminManualVerificationAlertParams
): Promise<{ delivered: boolean; provider: string; recipients: string[]; error?: string }> {
  const recipients = await resolveAdminRecipientEmails()
  const adminDb = getAdminDb()
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'https://shopbenchtech.com').replace(/\/$/, '')
  const reviewUrl = `${siteUrl}/admin/verifications?status=under_review`
  const now = new Date().toISOString()

  const subject = `[BenchTech Action Required] Manual Seller Verification: ${params.displayName}`
  const flagListText = params.flags.length
    ? params.flags.map((f) => `- ${f}`).join('\n')
    : `- ${params.reason}`

  const textBody = [
    'A seller verification application was flagged by BenchTech automated checks and requires manual Admin review.',
    '',
    `Store / Applicant: ${params.displayName} (${params.sellerType === 'business' ? 'Registered Business' : 'Individual Seller'})`,
    `Legal Name: ${params.legalName}`,
    `Email: ${params.email || 'Not provided'}`,
    `Phone: ${params.phone}`,
    `Payout Bank: ${params.bankName} — ${params.accountNumber} (${params.accountHolderName})`,
    '',
    'Flagged Reason(s):',
    flagListText,
    '',
    `Review & Decide: ${reviewUrl}`,
  ].join('\n')

  const htmlBody = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; color: #0f172a; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden;">
      <div style="background: #0f172a; color: #ffffff; padding: 20px 24px;">
        <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: #f59e0b; font-weight: 700;">BenchTech Risk &amp; Verification Alert</div>
        <h2 style="margin: 6px 0 0; font-size: 18px; font-weight: 800;">Manual Seller Review Required</h2>
      </div>
      <div style="padding: 24px; font-size: 14px; line-height: 1.6;">
        <p style="margin-top: 0;">An application was held for manual review because it triggered an extreme verification flag:</p>
        <div style="background: #fef2f2; border: 1px solid #fecaca; border-radius: 12px; padding: 14px 16px; margin: 16px 0; color: #991b1b;">
          <strong style="display:block; margin-bottom: 6px;">Flagged Issue(s):</strong>
          <ul style="margin: 0; padding-left: 18px;">
            ${(params.flags.length ? params.flags : [params.reason])
              .map((f) => `<li>${escapeHtml(f)}</li>`)
              .join('')}
          </ul>
        </div>
        <table style="width: 100%; border-collapse: collapse; font-size: 13px; margin: 16px 0;">
          <tr><td style="padding: 6px 0; color: #64748b;">Applicant / Store</td><td style="padding: 6px 0; font-weight: 700;">${escapeHtml(params.displayName)} (${params.sellerType === 'business' ? 'Business' : 'Individual'})</td></tr>
          <tr><td style="padding: 6px 0; color: #64748b;">Legal Name</td><td style="padding: 6px 0; font-weight: 600;">${escapeHtml(params.legalName)}</td></tr>
          <tr><td style="padding: 6px 0; color: #64748b;">Email</td><td style="padding: 6px 0;">${escapeHtml(params.email || 'Not provided')}</td></tr>
          <tr><td style="padding: 6px 0; color: #64748b;">Phone</td><td style="padding: 6px 0;">${escapeHtml(params.phone)}</td></tr>
          <tr><td style="padding: 6px 0; color: #64748b;">Payout Bank</td><td style="padding: 6px 0;">${escapeHtml(params.bankName)} &bull; ${escapeHtml(params.accountNumber)} (${escapeHtml(params.accountHolderName)})</td></tr>
        </table>
        <div style="margin-top: 22px;">
          <a href="${reviewUrl}" style="display: inline-block; background: #2563eb; color: #ffffff; text-decoration: none; font-weight: 700; padding: 12px 20px; border-radius: 10px; font-size: 13px;">Open Verification Queue &rarr;</a>
        </div>
      </div>
    </div>
  `

  // Always create an in-console escalation ticket so Admins see it immediately in Support Desk too
  try {
    await adminDb.from('support_tickets').insert({
      ticket_number: `VER-${Date.now().toString(36).toUpperCase().slice(-6)}`,
      user_id: params.sellerId,
      customer_name: params.displayName,
      customer_email: params.email || null,
      customer_phone: params.phone || null,
      category: 'seller_verification',
      queue: 'trust_safety',
      priority: 'P1',
      status: 'open',
      subject: `Manual KYC Review Required: ${params.displayName}`,
      summary: params.reason,
      next_action: `Review documents at ${reviewUrl}`,
      escalated_to_human: true,
      created_at: now,
      updated_at: now,
    })
  } catch {}

  let delivered = false
  let provider = 'none'
  let deliveryError: string | undefined

  const webhookUrl = (process.env.ADMIN_NOTIFICATION_WEBHOOK_URL || '').trim()

  const mailRes = await sendTransactionalEmail({
    to: recipients,
    subject,
    html: htmlBody,
    text: textBody,
    fromName: 'BenchTech Risk & Verification Alerts',
  })

  delivered = mailRes.delivered
  provider = mailRes.provider
  deliveryError = mailRes.error

  if (!delivered && webhookUrl) {
    provider = 'webhook'
    try {
      const res = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          event: 'manual_seller_verification_required',
          recipients,
          subject,
          text: textBody,
          seller: params,
          reviewUrl,
        }),
        signal: AbortSignal.timeout(5000),
      })
      delivered = res.ok
      if (!res.ok) deliveryError = `Webhook HTTP ${res.status}`
    } catch (err: unknown) {
      deliveryError = err instanceof Error ? err.message : 'Webhook failed'
    }
  }

  try {
    await adminDb.from('audit_events').insert({
      actor_id: params.sellerId,
      action: 'admin_verification_alert_email',
      target_type: 'seller_verification',
      target_id: params.sellerId,
      result: delivered ? 'sent' : 'queued_console_only',
      metadata: {
        provider,
        recipients,
        delivered,
        error: deliveryError || null,
        flags: params.flags,
        reason: params.reason,
        review_url: reviewUrl,
      },
    })
  } catch {}

  return { delivered, provider, recipients, error: deliveryError }
}

/**
 * Sends a non-blocking operational alert email to BenchTech admins (including admin@shopbenchtech.com)
 * for automated events such as 24-hour seller fulfilment SLA breaches.
 */
export async function notifyAdminsOfOperationalAlert(params: {
  subject: string
  headline: string
  summary: string
  ctaPath?: string
  ctaLabel?: string
  targetId?: string
}): Promise<{ delivered: boolean; provider: string; recipients: string[] }> {
  const recipients = await resolveAdminRecipientEmails()
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'https://shopbenchtech.com').replace(/\/$/, '')
  const actionUrl = `${siteUrl}${params.ctaPath || '/admin/orders'}`
  const ctaLabel = params.ctaLabel || 'Open Admin Console'

  const text = `${params.headline}\n\n${params.summary}\n\n${ctaLabel}: ${actionUrl}`
  const html = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:600px;margin:0 auto;color:#0f172a;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;">
      <div style="background:#0f172a;color:#ffffff;padding:20px 24px;">
        <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.08em;color:#f59e0b;font-weight:700;">BenchTech Operations Alert</div>
        <h2 style="margin:6px 0 0;font-size:18px;font-weight:800;">${escapeHtml(params.headline)}</h2>
      </div>
      <div style="padding:24px;font-size:14px;line-height:1.6;">
        <p style="margin-top:0;">${escapeHtml(params.summary)}</p>
        <div style="margin-top:20px;">
          <a href="${actionUrl}" style="display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:10px;font-size:13px;">${escapeHtml(ctaLabel)} &rarr;</a>
        </div>
      </div>
    </div>
  `

  const res = await sendTransactionalEmail({
    to: recipients,
    subject: params.subject,
    html,
    text,
    fromName: 'BenchTech Ops Alerts',
  })

  return { delivered: res.delivered, provider: res.provider, recipients }
}
