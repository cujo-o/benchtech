import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getAdminDb } from '@/lib/supabase/admin'
import { ProGate } from '@/components/seller/ProGate'
import type { SellerTeamMember, SellerBranch } from '@/app/seller/proActions'
import type { TeamPermissionKey } from '@/lib/seller/proConstants'
import { TeamManagementClient } from './TeamManagementClient'
import { Users } from 'lucide-react'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Seller Team & Permissions | BenchTech Seller Pro',
}

export default async function SellerTeamPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/login?next=/seller/team')

  const adminDb = getAdminDb()
  const [{ data: profile }, { data: events }] = await Promise.all([
    adminDb
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle(),
    adminDb
      .from('audit_events')
      .select('id, action, result, metadata, created_at')
      .eq('actor_id', user.id)
      .in('action', [
        'seller_team_member',
        'seller_store_branch',
        'seller_team_activity',
      ])
      .order('created_at', { ascending: false })
      .limit(150),
  ])

  const members: SellerTeamMember[] = []
  const branches: SellerBranch[] = []
  const activityLogs: Array<{
    id: string
    actorName: string
    summary: string
    category: string
    timestamp: string
  }> = []

  for (const ev of events || []) {
    const m = (ev.metadata || {}) as Record<string, unknown>
    if (ev.action === 'seller_team_member') {
      members.push({
        id: ev.id,
        email: String(m.email || ''),
        fullName: String(m.fullName || 'Team Member'),
        role: String(m.role || 'customer_support'),
        permissions: Array.isArray(m.permissions)
          ? (m.permissions as TeamPermissionKey[])
          : [],
        assignedBranchIds: Array.isArray(m.assignedBranchIds)
          ? m.assignedBranchIds.map(String)
          : [],
        status: (ev.result as SellerTeamMember['status']) || 'invited',
        invitedAt: String(m.invitedAt || ev.created_at),
        updatedAt: String(m.updatedAt || ev.created_at),
      })
    } else if (ev.action === 'seller_store_branch' && ev.result !== 'deleted') {
      branches.push({
        id: ev.id,
        name: String(m.name || 'Branch'),
        district: String(m.district || 'Abuja'),
        address: String(m.address || ''),
        phone: String(m.phone || ''),
        operatingHours: String(m.operatingHours || ''),
        managerName: String(m.managerName || ''),
        isPrimary: Boolean(m.isPrimary),
        stockByProduct:
          (m.stockByProduct as SellerBranch['stockByProduct']) || {},
        createdAt: ev.created_at,
      })
    } else if (ev.action === 'seller_team_activity') {
      activityLogs.push({
        id: ev.id,
        actorName: String(m.actor_name || 'Staff'),
        summary: String(m.summary || ''),
        category: String(m.category || 'general'),
        timestamp: String(m.timestamp || ev.created_at),
      })
    }
  }

  return (
    <ProGate
      profile={profile as Record<string, unknown> | null}
      requiredTier="pro_max"
      featureTitle="Seller Team & Role Permissions"
      featureDescription="Delegate catalog, order dispatch, inventory, and customer support across staff accounts with branch scoping and audit trails on Seller Pro Max."
    >
      <div className="space-y-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-purple-600 dark:text-purple-400" />
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900 dark:text-white">
              Seller Team &amp; Role Permissions
            </h1>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Delegate store operations securely with individual accounts, branch scoping, backend permission enforcement, and a full activity audit log.
          </p>
        </div>

        <TeamManagementClient
          members={members}
          branches={branches}
          activityLogs={activityLogs}
          ownerName={profile?.business_name || profile?.full_name || 'Primary Owner'}
        />
      </div>
    </ProGate>
  )
}
