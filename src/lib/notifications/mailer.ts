import nodemailer from 'nodemailer'

export interface TransactionalEmailInput {
  to: string[]
  subject: string
  html: string
  text: string
  fromName?: string
  replyTo?: string
}

export interface TransactionalEmailResult {
  delivered: boolean
  provider: 'zoho_smtp' | 'resend' | 'brevo' | 'none'
  error?: string
}

function getDefaultFrom(fromName?: string): { formatted: string; address: string } {
  const configured = (
    process.env.EMAIL_FROM ||
    process.env.SMTP_FROM ||
    process.env.RESEND_FROM_EMAIL ||
    ''
  ).trim()

  if (configured) {
    const match = configured.match(/<([^>]+)>/)
    return {
      formatted: configured,
      address: match?.[1] || configured,
    }
  }

  const smtpUser = (
    process.env.SMTP_USER ||
    process.env.ZOHO_SMTP_USER ||
    'admin@shopbenchtech.com'
  ).trim()
  const label = fromName || 'BenchTech'
  return {
    formatted: `${label} <${smtpUser}>`,
    address: smtpUser,
  }
}

/**
 * Unified non-blocking transactional email sender for BenchTech.
 * Priority:
 *  1. Zoho Mail SMTP (SMTP_PASS / ZOHO_SMTP_PASS + admin@shopbenchtech.com)
 *  2. Resend API (RESEND_API_KEY)
 *  3. Brevo API (BREVO_API_KEY)
 * Never throws so order, checkout, or verification flows are never blocked.
 */
export async function sendTransactionalEmail(
  input: TransactionalEmailInput
): Promise<TransactionalEmailResult> {
  const recipients = Array.from(
    new Set(
      (input.to || [])
        .map((e) => e.trim().toLowerCase())
        .filter((e) => e.includes('@'))
    )
  )

  if (recipients.length === 0) {
    return { delivered: false, provider: 'none', error: 'No valid recipient email.' }
  }

  const from = getDefaultFrom(input.fromName)

  const smtpPass = (
    process.env.SMTP_PASS ||
    process.env.ZOHO_SMTP_PASS ||
    process.env.ZOHO_MAIL_PASSWORD ||
    ''
  ).trim()

  // 1. Zoho Mail SMTP (matches Supabase Auth custom SMTP setup on admin@shopbenchtech.com)
  if (smtpPass) {
    const smtpUser = (
      process.env.SMTP_USER ||
      process.env.ZOHO_SMTP_USER ||
      'admin@shopbenchtech.com'
    ).trim()
    const explicitHost = (
      process.env.SMTP_HOST ||
      process.env.ZOHO_SMTP_HOST ||
      ''
    ).trim()
    const smtpPort = Number(
      process.env.SMTP_PORT || process.env.ZOHO_SMTP_PORT || 465
    )

    // Custom-domain Zoho Mail accounts (e.g. admin@shopbenchtech.com) use smtppro.zoho.com;
    // try configured host first, or custom-domain smtppro.zoho.com -> smtp.zoho.com automatically.
    const isCustomDomain =
      smtpUser.includes('@') && !smtpUser.toLowerCase().endsWith('@zoho.com')
    const candidateHosts = explicitHost
      ? [explicitHost]
      : isCustomDomain
      ? ['smtppro.zoho.com', 'smtp.zoho.com']
      : ['smtp.zoho.com', 'smtppro.zoho.com']

    let lastSmtpError = 'Zoho SMTP send failed'

    for (const smtpHost of candidateHosts) {
      try {
        const transporter = nodemailer.createTransport({
          host: smtpHost,
          port: smtpPort,
          secure: smtpPort === 465,
          auth: {
            user: smtpUser,
            pass: smtpPass,
          },
          connectionTimeout: 6000,
          greetingTimeout: 5000,
          socketTimeout: 8000,
        })

        await transporter.sendMail({
          from: from.formatted,
          to: recipients.join(', '),
          replyTo: input.replyTo || from.address,
          subject: input.subject,
          text: input.text,
          html: input.html,
        })

        return { delivered: true, provider: 'zoho_smtp' }
      } catch (err: unknown) {
        lastSmtpError =
          err instanceof Error ? `${smtpHost}: ${err.message}` : `${smtpHost}: send failed`
      }
    }

    return {
      delivered: false,
      provider: 'zoho_smtp',
      error: lastSmtpError,
    }
  }

  // 2. Resend fallback
  const resendKey = (process.env.RESEND_API_KEY || '').trim()
  if (resendKey) {
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: from.formatted,
          to: recipients,
          subject: input.subject,
          html: input.html,
          text: input.text,
        }),
        signal: AbortSignal.timeout(5000),
      })
      if (res.ok) return { delivered: true, provider: 'resend' }
      const errBody = await res.text()
      return {
        delivered: false,
        provider: 'resend',
        error: `Resend HTTP ${res.status}: ${errBody.slice(0, 180)}`,
      }
    } catch (err: unknown) {
      return {
        delivered: false,
        provider: 'resend',
        error: err instanceof Error ? err.message : 'Resend request failed',
      }
    }
  }

  // 3. Brevo fallback
  const brevoKey = (process.env.BREVO_API_KEY || '').trim()
  if (brevoKey) {
    try {
      const res = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'api-key': brevoKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          sender: { name: input.fromName || 'BenchTech', email: from.address },
          to: recipients.map((email) => ({ email })),
          subject: input.subject,
          htmlContent: input.html,
          textContent: input.text,
        }),
        signal: AbortSignal.timeout(5000),
      })
      if (res.ok) return { delivered: true, provider: 'brevo' }
      const errBody = await res.text()
      return {
        delivered: false,
        provider: 'brevo',
        error: `Brevo HTTP ${res.status}: ${errBody.slice(0, 180)}`,
      }
    } catch (err: unknown) {
      return {
        delivered: false,
        provider: 'brevo',
        error: err instanceof Error ? err.message : 'Brevo request failed',
      }
    }
  }

  return {
    delivered: false,
    provider: 'none',
    error:
      'No email credentials configured. Set SMTP_PASS (your Zoho Mail App Password for admin@shopbenchtech.com) in hosting env vars.',
  }
}
