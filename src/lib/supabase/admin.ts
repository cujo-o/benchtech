import { createClient, type SupabaseClient } from '@supabase/supabase-js'

let cachedAdminClient: SupabaseClient | null = null

/**
 * Fail-fast server-side Supabase service-role client.
 * Never falls back silently to the public anon key.
 */
export function getAdminDb(): SupabaseClient {
  if (cachedAdminClient) return cachedAdminClient

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!url) {
    throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL environment variable.')
  }
  if (!serviceRoleKey) {
    throw new Error(
      'Missing SUPABASE_SERVICE_ROLE_KEY environment variable on server.'
    )
  }

  cachedAdminClient = createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  return cachedAdminClient
}

type ProfileLike = Record<string, unknown> | null | undefined

function getRolesList(profile: ProfileLike): string[] {
  if (!profile) return []
  if (Array.isArray(profile.roles)) return profile.roles.map(String)
  if (typeof profile.role === 'string' && profile.role) return [profile.role]
  return []
}

export function isAdminProfile(profile: ProfileLike): boolean {
  if (!profile) return false
  const roles = getRolesList(profile)
  return (
    profile.role === 'admin' ||
    profile.is_admin === true ||
    roles.includes('admin')
  )
}

export function isDelivererProfile(profile: ProfileLike): boolean {
  if (!profile) return false
  const roles = getRolesList(profile)
  return (
    profile.role === 'delivery' ||
    profile.is_delivery === true ||
    roles.includes('delivery') ||
    isAdminProfile(profile)
  )
}

export function isSellerProfile(profile: ProfileLike): boolean {
  if (!profile) return false
  const roles = getRolesList(profile)
  return (
    profile.role === 'seller' ||
    profile.is_seller === true ||
    roles.includes('seller') ||
    Boolean(profile.business_name) ||
    isAdminProfile(profile)
  )
}

export function hasCompletedSellerOnboarding(profile: ProfileLike): boolean {
  if (!profile) return false
  if (isAdminProfile(profile)) return true
  const vState = String(profile.verification_state || '')
  const trustStatus = String(profile.tech_trust_status || '')
  return (
    vState === 'verified' ||
    vState === 'under_review' ||
    vState === 'action_required' ||
    trustStatus === 'verified' ||
    trustStatus === 'pending'
  )
}

export function isProMaxSellerProfile(profile: ProfileLike): boolean {
  if (!profile) return false
  return (
    profile.seller_plan === 'pro_max' ||
    profile.subscription_tier === 'pro_max' ||
    isAdminProfile(profile)
  )
}

export function isProSellerProfile(profile: ProfileLike): boolean {
  if (!profile) return false
  return (
    profile.seller_plan === 'pro' ||
    profile.seller_plan === 'pro_max' ||
    profile.subscription_tier === 'pro' ||
    profile.subscription_tier === 'pro_max' ||
    profile.subscription_plan === 'professional' ||
    isAdminProfile(profile)
  )
}

/**
 * Prevents open-redirect attacks (blocks //evil.com, https://..., backslashes, control chars).
 */
export function sanitizeRedirectPath(
  raw: string | null | undefined,
  fallback = '/feed'
): string {
  if (!raw || typeof raw !== 'string') return fallback
  const trimmed = raw.trim()
  if (!trimmed.startsWith('/')) return fallback
  if (trimmed.startsWith('//') || trimmed.startsWith('/\\')) return fallback
  if (/[\r\n\0]/.test(trimmed)) return fallback
  try {
    const parsed = new URL(trimmed, 'http://localhost')
    if (parsed.origin !== 'http://localhost') return fallback
    return `${parsed.pathname}${parsed.search}${parsed.hash}`
  } catch {
    return fallback
  }
}

/**
 * Strips PostgREST filter syntax characters from untrusted search terms.
 */
export function sanitizePostgrestTerm(raw: string): string {
  return String(raw || '')
    .replace(/[,()\\*%'"`]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 100)
}

const SENSITIVE_SPEC_KEYS = new Set([
  'serial_number',
  'serial',
  'imei',
  'ownership_proof_url',
  'product_verification',
  'purchase_cost',
  'supplier_cost',
  'private_notes',
])

/**
 * Removes private seller verification / serial / cost keys before returning specs to buyers or AI tools.
 */
export function stripSensitiveSpecs<T>(specs: T): Record<string, unknown> {
  if (!specs || typeof specs !== 'object' || Array.isArray(specs)) {
    return {}
  }
  const clean: Record<string, unknown> = {}
  for (const [key, val] of Object.entries(specs as Record<string, unknown>)) {
    if (SENSITIVE_SPEC_KEYS.has(key.toLowerCase())) continue
    clean[key] = val
  }
  return clean
}
