import { getAdminDb, isAdminProfile } from '@/lib/supabase/admin'

/**
 * Server-side least-privilege financial RBAC check (Item 13 / Test Scenario #13).
 * Blocks delegated branch/team staff from modifying payout bank details or requesting
 * bank withdrawals unless explicitly granted finance/payout permission by the business owner.
 */
export async function assertSellerFinancialAccess(
  userId: string,
  userEmail: string | null | undefined,
  actionName: string
): Promise<{ allowed: boolean; error?: string }> {
  const adminDb = getAdminDb()

  const { data: profile } = await adminDb
    .from('profiles')
    .select('id, email, role, roles, is_admin, is_seller, business_name')
    .eq('id', userId)
    .maybeSingle()

  if (!profile) {
    return { allowed: false, error: 'Account profile not found.' }
  }

  // Platform admins always pass
  if (isAdminProfile(profile)) {
    return { allowed: true }
  }

  const normalizedEmail = (userEmail || profile.email || '').trim().toLowerCase()

  // Check if this user is registered as a delegated staff member on any seller store.
  // Filters directly in Postgres by metadata->>email (case-insensitive) so it never
  // depends on a global row window and cannot fail open as total audit rows grow.
  if (normalizedEmail) {
    const escapedEmail = normalizedEmail.replace(/[%_\\]/g, '\\$&')
    const { data: teamEvents, error: rbacQueryErr } = await adminDb
      .from('audit_events')
      .select('actor_id, target_id, metadata, created_at')
      .eq('action', 'seller_team_member_updated')
      .filter('metadata->>email', 'ilike', escapedEmail)
      .neq('actor_id', userId)
      .order('created_at', { ascending: false })
      .limit(20)

    if (rbacQueryErr) {
      return {
        allowed: false,
        error: 'Could not verify financial permissions right now. Please try again.',
      }
    }

    const latestDelegatedRecord = (teamEvents || []).find((ev) => {
      const meta = (ev.metadata || {}) as Record<string, unknown>
      const memberEmail = String(meta.email || '').trim().toLowerCase()
      return memberEmail === normalizedEmail && ev.actor_id && ev.actor_id !== userId
    })

    if (latestDelegatedRecord) {
      const meta = (latestDelegatedRecord.metadata || {}) as Record<string, unknown>
      const status = String(meta.status || 'active')
      const role = String(meta.role || 'staff')
      const permissions = Array.isArray(meta.permissions)
        ? meta.permissions.map(String)
        : []

      const isExplicitlyAuthorized =
        status === 'active' &&
        (permissions.includes('manage_payouts') ||
          permissions.includes('manage_finance') ||
          permissions.includes('owner'))

      if (!isExplicitlyAuthorized) {
        try {
          await adminDb.from('audit_events').insert({
            actor_id: userId,
            action: 'seller_rbac_denied',
            target_type: 'financial_action',
            target_id: String(latestDelegatedRecord.actor_id),
            result: 'denied',
            metadata: {
              attempted_action: actionName,
              member_email: normalizedEmail,
              member_role: role,
              member_status: status,
              permissions,
            },
          })
        } catch {}

        return {
          allowed: false,
          error:
            'Forbidden: Only the business owner or a finance-authorized user can modify settlement bank details or initiate bank withdrawals.',
        }
      }
    }
  }

  return { allowed: true }
}
