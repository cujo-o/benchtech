'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  inviteTeamMemberAction,
  updateTeamMemberAction,
  type SellerTeamMember,
  type SellerBranch,
} from '@/app/seller/proActions'
import {
  PREDEFINED_ROLES,
  PERMISSION_OPTIONS,
  type TeamPermissionKey,
} from '@/lib/seller/proConstants'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Users,
  UserPlus,
  ShieldCheck,
  Clock,
  Loader2,
  Ban,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react'

interface ActivityLogItem {
  id: string
  actorName: string
  summary: string
  category: string
  timestamp: string
}

interface Props {
  members: SellerTeamMember[]
  branches: SellerBranch[]
  activityLogs: ActivityLogItem[]
  ownerName: string
}

export function TeamManagementClient({
  members,
  branches,
  activityLogs,
  ownerName,
}: Props) {
  const router = useRouter()
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState('order_manager')
  const [permissions, setPermissions] = useState<TeamPermissionKey[]>(
    PREDEFINED_ROLES.order_manager.defaultPermissions
  )
  const [assignedBranchIds, setAssignedBranchIds] = useState<string[]>([])
  const [submitting, setSubmitting] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{
    type: 'error' | 'success'
    message: string
  } | null>(null)

  function handleRoleChange(nextRole: string) {
    setRole(nextRole)
    const preset = PREDEFINED_ROLES[nextRole]
    if (preset) setPermissions([...preset.defaultPermissions])
  }

  function togglePerm(key: TeamPermissionKey) {
    setPermissions((prev) =>
      prev.includes(key) ? prev.filter((p) => p !== key) : [...prev, key]
    )
  }

  function toggleBranch(branchId: string) {
    setAssignedBranchIds((prev) =>
      prev.includes(branchId)
        ? prev.filter((id) => id !== branchId)
        : [...prev, branchId]
    )
  }

  async function handleInvite(e: React.FormEvent) {
    e.preventDefault()
    setSubmitting(true)
    setFeedback(null)
    const res = await inviteTeamMemberAction({
      email,
      fullName,
      role,
      permissions,
      assignedBranchIds,
    })
    setSubmitting(false)
    if (res.error) {
      setFeedback({ type: 'error', message: res.error })
      return
    }
    setFullName('')
    setEmail('')
    setFeedback({
      type: 'success',
      message: 'Employee invitation logged with backend RBAC permissions.',
    })
    router.refresh()
  }

  async function handleStatusChange(
    memberId: string,
    status: SellerTeamMember['status']
  ) {
    setBusyId(memberId)
    setFeedback(null)
    const res = await updateTeamMemberAction({ memberId, status })
    setBusyId(null)
    if (res.error) {
      setFeedback({ type: 'error', message: res.error })
      return
    }
    setFeedback({
      type: 'success',
      message: `Team member access updated to "${status}".`,
    })
    router.refresh()
  }

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          className={`p-3.5 rounded-2xl border text-xs font-semibold flex items-center gap-2 ${
            feedback.type === 'error'
              ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-700 dark:text-red-300'
              : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200'
          }`}
        >
          {feedback.type === 'error' ? (
            <AlertCircle className="w-4 h-4 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Invite Form (5 cols) */}
        <form
          onSubmit={handleInvite}
          className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 space-y-4 text-xs"
        >
          <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
            <UserPlus className="w-4 h-4 text-blue-600" />
            <div>
              <h2 className="font-black text-sm">Invite Store Employee</h2>
              <p className="text-[11px] text-slate-400">
                Primary owner ({ownerName}) retains full admin &amp; payout control.
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                Employee Full Name
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Ibrahim Musa"
                className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                Employee Email Address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="staff@yourstore.ng"
                className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                Predefined Role Template
              </label>
              <select
                value={role}
                onChange={(e) => handleRoleChange(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold"
              >
                {Object.entries(PREDEFINED_ROLES).map(([key, r]) => (
                  <option key={key} value={key}>
                    {r.label}
                  </option>
                ))}
              </select>
              <p className="text-[10px] text-slate-400 mt-1">
                {PREDEFINED_ROLES[role]?.description}
              </p>
            </div>

            <div className="space-y-1.5">
              <span className="font-bold text-slate-700 dark:text-slate-300 block">
                Granular Backend Permissions
              </span>
              <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                {PERMISSION_OPTIONS.map((opt) => (
                  <label
                    key={opt.key}
                    className={`flex items-center gap-2 p-2 rounded-xl border cursor-pointer ${
                      opt.sensitive
                        ? 'bg-amber-50/50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900'
                        : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200/70 dark:border-slate-700'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={permissions.includes(opt.key)}
                      onChange={() => togglePerm(opt.key)}
                    />
                    <span className="text-[11px] font-medium">{opt.label}</span>
                  </label>
                ))}
              </div>
            </div>

            {branches.length > 0 && (
              <div className="space-y-1.5">
                <span className="font-bold text-slate-700 dark:text-slate-300 block">
                  Restrict to Branch Locations (Optional)
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {branches.map((b) => {
                    const active = assignedBranchIds.includes(b.id)
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => toggleBranch(b.id)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer transition ${
                          active
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {b.name}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
          </div>

          <Button
            type="submit"
            disabled={submitting}
            className="w-full h-10 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold gap-1.5 cursor-pointer"
          >
            {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>Send Employee Invitation</span>
          </Button>
        </form>

        {/* Team Roster + Activity Log (7 cols) */}
        <div className="lg:col-span-7 space-y-5">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-blue-600" />
                <h2 className="font-black text-sm">
                  Team Members &amp; Access Control ({members.length})
                </h2>
              </div>
              <Badge className="bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 text-[10px]">
                <ShieldCheck className="w-3 h-3 mr-1" /> Server-Enforced RBAC
              </Badge>
            </div>

            {members.length > 0 ? (
              <div className="space-y-3">
                {members.map((m) => (
                  <div
                    key={m.id}
                    className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-black text-sm text-slate-900 dark:text-white">
                          {m.fullName}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {m.email} •{' '}
                          <strong>
                            {PREDEFINED_ROLES[m.role]?.label || m.role}
                          </strong>
                        </p>
                      </div>
                      <Badge
                        className={`text-[10px] font-bold uppercase ${
                          m.status === 'active'
                            ? 'bg-emerald-50 text-emerald-700'
                            : m.status === 'invited'
                            ? 'bg-blue-50 text-blue-700'
                            : 'bg-red-50 text-red-700'
                        }`}
                      >
                        {m.status}
                      </Badge>
                    </div>

                    <div className="flex flex-wrap gap-1">
                      {m.permissions.map((p) => (
                        <span
                          key={p}
                          className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-semibold"
                        >
                          {p.replace(/_/g, ' ')}
                        </span>
                      ))}
                    </div>

                    <div className="flex flex-wrap gap-2 pt-1">
                      {m.status !== 'active' && m.status !== 'revoked' && (
                        <Button
                          type="button"
                          size="xs"
                          disabled={busyId === m.id}
                          onClick={() => handleStatusChange(m.id, 'active')}
                          className="bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] rounded-lg cursor-pointer"
                        >
                          Activate Access
                        </Button>
                      )}
                      {m.status === 'active' && (
                        <Button
                          type="button"
                          size="xs"
                          variant="outline"
                          disabled={busyId === m.id}
                          onClick={() => handleStatusChange(m.id, 'suspended')}
                          className="text-[11px] rounded-lg border-amber-300 text-amber-700 cursor-pointer"
                        >
                          Suspend
                        </Button>
                      )}
                      {m.status !== 'revoked' && (
                        <Button
                          type="button"
                          size="xs"
                          variant="outline"
                          disabled={busyId === m.id}
                          onClick={() => handleStatusChange(m.id, 'revoked')}
                          className="text-[11px] rounded-lg border-red-300 text-red-600 gap-1 cursor-pointer"
                        >
                          <Ban className="w-3 h-3" /> Revoke Access
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-center text-slate-400 py-6">
                No employees invited yet. Use the form to delegate inventory, order fulfillment, or support roles safely.
              </p>
            )}
          </div>

          {/* Employee Activity Log */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 space-y-3 text-xs">
            <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <Clock className="w-4 h-4 text-slate-500" />
              <h2 className="font-black text-sm">
                Employee &amp; Store Activity Audit Log
              </h2>
            </div>

            {activityLogs.length > 0 ? (
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {activityLogs.map((log) => (
                  <div
                    key={log.id}
                    className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 flex items-start justify-between gap-2"
                  >
                    <div>
                      <p className="font-semibold text-slate-800 dark:text-slate-200">
                        {log.summary}
                      </p>
                      <p className="text-[10px] text-slate-400">
                        By {log.actorName} •{' '}
                        {new Date(log.timestamp).toLocaleString('en-NG')}
                      </p>
                    </div>
                    <Badge className="text-[9px] capitalize shrink-0">
                      {log.category}
                    </Badge>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-slate-400 text-center py-4">
                Sensitive store actions (inventory updates, transfers, invites, promos) are automatically logged here.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
