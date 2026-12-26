'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import {
  getAdminDb,
  isProMaxSellerProfile,
  isProSellerProfile,
} from '@/lib/supabase/admin'
import {
  PREDEFINED_ROLES,
  type TeamPermissionKey,
} from '@/lib/seller/proConstants'
import { invalidateSellerReputationCache } from '@/lib/reputation/engine'

export type { TeamPermissionKey }

export interface SellerTeamMember {
  id: string
  email: string
  fullName: string
  role: string
  permissions: TeamPermissionKey[]
  assignedBranchIds: string[]
  status: 'invited' | 'active' | 'suspended' | 'revoked'
  invitedAt: string
  updatedAt: string
}

export interface SellerBranch {
  id: string
  name: string
  district: string
  address: string
  phone: string
  operatingHours: string
  managerName: string
  isPrimary: boolean
  stockByProduct: Record<string, { quantity: number; lowStockThreshold: number }>
  createdAt: string
}

export interface BranchStockTransfer {
  id: string
  fromBranchId: string
  fromBranchName: string
  toBranchId: string
  toBranchName: string
  productId: string
  productTitle: string
  quantity: number
  note: string
  status: 'pending' | 'confirmed' | 'cancelled'
  createdAt: string
  confirmedAt?: string | null
}

export interface ScheduledPromotion {
  id: string
  title: string
  type: 'limited_time' | 'bundle' | 'promo_code' | 'seasonal'
  promoCode?: string | null
  discountType: 'percentage' | 'fixed'
  discountValue: number
  bundlePrice?: number | null
  productIds: string[]
  startAt: string
  endAt: string
  maxUses?: number | null
  minOrderAmount?: number | null
  status: 'scheduled' | 'active' | 'completed' | 'cancelled'
  createdAt: string
}

/**
 * Backend RBAC verification helper (Spec §2 & §3).
 * Primary store owner always has full access; delegated team accounts are enforced strictly server-side.
 */
async function assertSellerStoreAccess(
  requiredPermission?: TeamPermissionKey,
  requiredTier?: 'pro' | 'pro_max'
) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) throw new Error('Authentication required.')
  const adminDb = getAdminDb()

  const { data: profile } = await adminDb
    .from('profiles')
    .select(
      'id, email, full_name, business_name, role, roles, is_seller, is_admin, seller_plan, subscription_tier, subscription_plan'
    )
    .eq('id', user.id)
    .maybeSingle()

  if (!profile) throw new Error('User profile not found.')

  // Primary store owner or admin
  const isOwner =
    profile.role === 'seller' ||
    profile.is_seller === true ||
    profile.role === 'admin' ||
    profile.is_admin === true ||
    (Array.isArray(profile.roles) &&
      (profile.roles.includes('seller') || profile.roles.includes('admin')))

  if (isOwner) {
    if (requiredTier === 'pro_max' && !isProMaxSellerProfile(profile)) {
      throw new Error('This feature requires an active Seller Pro Max subscription.')
    }
    if (requiredTier === 'pro' && !isProSellerProfile(profile)) {
      throw new Error('This feature requires an active Seller Pro or Pro Max subscription.')
    }
    return {
      user,
      profile,
      adminDb,
      storeOwnerId: user.id,
      isStoreOwner: true,
    }
  }

  // Otherwise check active team membership by email
  const { data: membership } = await adminDb
    .from('audit_events')
    .select('*')
    .eq('action', 'seller_team_member')
    .eq('result', 'active')
    .filter('metadata->>email', 'eq', (user.email || '').toLowerCase())
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (!membership) {
    throw new Error('Forbidden: Active seller or authorized store team membership required.')
  }

  const meta = (membership.metadata || {}) as Record<string, unknown>
  const perms: string[] = Array.isArray(meta.permissions)
    ? meta.permissions.map(String)
    : []

  if (requiredPermission && !perms.includes(requiredPermission)) {
    throw new Error(`Forbidden: Missing required store permission (${requiredPermission}).`)
  }

  return {
    user,
    profile,
    adminDb,
    storeOwnerId: membership.actor_id,
    isStoreOwner: false,
  }
}

async function logTeamActivity(
  adminDb: ReturnType<typeof getAdminDb>,
  storeOwnerId: string,
  actorId: string,
  actorName: string,
  summary: string,
  category: string
) {
  await adminDb.from('audit_events').insert({
    actor_id: storeOwnerId,
    action: 'seller_team_activity',
    target_type: category,
    target_id: actorId,
    result: 'logged',
    metadata: {
      actor_id: actorId,
      actor_name: actorName,
      summary,
      category,
      timestamp: new Date().toISOString(),
    },
  })
}

/* =========================================================================
   1. SELLER TEAM & PERMISSIONS (Spec §2)
   ========================================================================= */
export async function inviteTeamMemberAction(input: {
  email: string
  fullName: string
  role: string
  permissions: TeamPermissionKey[]
  assignedBranchIds: string[]
}): Promise<{ success?: boolean; error?: string }> {
  try {
    const { user, profile, adminDb, storeOwnerId, isStoreOwner } =
      await assertSellerStoreAccess(undefined, 'pro_max')
    if (!isStoreOwner) {
      return { error: 'Only the primary store owner can invite or manage team members.' }
    }

    const email = input.email.trim().toLowerCase()
    if (!email || !email.includes('@')) {
      return { error: 'Enter a valid employee email address.' }
    }
    if (!input.fullName.trim()) {
      return { error: 'Employee name is required.' }
    }

    const safePermissions = Array.from(new Set(input.permissions || []))
    const now = new Date().toISOString()

    await adminDb.from('audit_events').insert({
      actor_id: storeOwnerId,
      action: 'seller_team_member',
      target_type: 'team_member',
      target_id: email,
      result: 'invited',
      metadata: {
        email,
        fullName: input.fullName.trim(),
        role: input.role || 'customer_support',
        permissions: safePermissions,
        assignedBranchIds: input.assignedBranchIds || [],
        invitedAt: now,
        updatedAt: now,
      },
    })

    await logTeamActivity(
      adminDb,
      storeOwnerId,
      user.id,
      profile.business_name || profile.full_name || 'Owner',
      `Invited ${input.fullName.trim()} (${email}) as ${PREDEFINED_ROLES[input.role]?.label || input.role}`,
      'team'
    )

    revalidatePath('/seller/team')
    return { success: true }
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : 'Failed to invite team member.' }
  }
}

export async function updateTeamMemberAction(input: {
  memberId: string
  role?: string
  permissions?: TeamPermissionKey[]
  assignedBranchIds?: string[]
  status?: 'invited' | 'active' | 'suspended' | 'revoked'
}): Promise<{ success?: boolean; error?: string }> {
  try {
    const { user, profile, adminDb, storeOwnerId, isStoreOwner } =
      await assertSellerStoreAccess(undefined, 'pro_max')
    if (!isStoreOwner) {
      return { error: 'Only the primary store owner can update team access.' }
    }

    const { data: ev } = await adminDb
      .from('audit_events')
      .select('*')
      .eq('id', input.memberId)
      .eq('actor_id', storeOwnerId)
      .eq('action', 'seller_team_member')
      .maybeSingle()

    if (!ev) return { error: 'Team member record not found.' }
    const meta = (ev.metadata || {}) as Record<string, unknown>
    const nextStatus = input.status || (ev.result as string)
    const now = new Date().toISOString()

    await adminDb
      .from('audit_events')
      .update({
        result: nextStatus,
        metadata: {
          ...meta,
          ...(input.role ? { role: input.role } : {}),
          ...(input.permissions ? { permissions: input.permissions } : {}),
          ...(input.assignedBranchIds
            ? { assignedBranchIds: input.assignedBranchIds }
            : {}),
          updatedAt: now,
        },
      })
      .eq('id', input.memberId)

    await logTeamActivity(
      adminDb,
      storeOwnerId,
      user.id,
      profile.business_name || profile.full_name || 'Owner',
      `Updated access for ${String(meta.fullName || meta.email)} → status: ${nextStatus}`,
      'team'
    )

    revalidatePath('/seller/team')
    return { success: true }
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : 'Could not update team member.' }
  }
}

/* =========================================================================
   2. MULTI-BRANCH STORE MANAGEMENT (Spec §3)
   ========================================================================= */
export async function saveBranchAction(input: {
  branchId?: string
  name: string
  district: string
  address: string
  phone: string
  operatingHours: string
  managerName: string
  isPrimary?: boolean
}): Promise<{ success?: boolean; error?: string }> {
  try {
    const { user, profile, adminDb, storeOwnerId } =
      await assertSellerStoreAccess('manage_inventory', 'pro_max')

    if (!input.name.trim() || !input.address.trim()) {
      return { error: 'Branch name and physical address are required.' }
    }

    const now = new Date().toISOString()
    if (input.branchId) {
      const { data: existing } = await adminDb
        .from('audit_events')
        .select('*')
        .eq('id', input.branchId)
        .eq('actor_id', storeOwnerId)
        .eq('action', 'seller_store_branch')
        .maybeSingle()

      if (!existing) return { error: 'Branch not found.' }
      const meta = (existing.metadata || {}) as Record<string, unknown>

      await adminDb
        .from('audit_events')
        .update({
          metadata: {
            ...meta,
            name: input.name.trim(),
            district: input.district.trim() || 'Wuse 2',
            address: input.address.trim(),
            phone: input.phone.trim(),
            operatingHours: input.operatingHours.trim() || 'Mon–Sat, 9am–6pm',
            managerName: input.managerName.trim(),
            isPrimary: Boolean(input.isPrimary),
            updatedAt: now,
          },
        })
        .eq('id', input.branchId)
    } else {
      await adminDb.from('audit_events').insert({
        actor_id: storeOwnerId,
        action: 'seller_store_branch',
        target_type: 'branch',
        target_id: storeOwnerId,
        result: 'active',
        metadata: {
          name: input.name.trim(),
          district: input.district.trim() || 'Wuse 2',
          address: input.address.trim(),
          phone: input.phone.trim(),
          operatingHours: input.operatingHours.trim() || 'Mon–Sat, 9am–6pm',
          managerName: input.managerName.trim(),
          isPrimary: Boolean(input.isPrimary),
          stockByProduct: {},
          createdAt: now,
        },
      })
    }

    await logTeamActivity(
      adminDb,
      storeOwnerId,
      user.id,
      profile.full_name || profile.business_name || 'Seller',
      `${input.branchId ? 'Updated' : 'Registered'} branch "${input.name.trim()}" (${input.district || 'Abuja'})`,
      'branch'
    )

    revalidatePath('/seller/branches')
    revalidatePath('/seller/team')
    return { success: true }
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : 'Failed to save branch.' }
  }
}

export async function updateBranchStockAction(input: {
  branchId: string
  productId: string
  quantity: number
  lowStockThreshold: number
}): Promise<{ success?: boolean; error?: string }> {
  try {
    const { user, profile, adminDb, storeOwnerId } =
      await assertSellerStoreAccess('manage_inventory', 'pro_max')

    const { data: branchEv } = await adminDb
      .from('audit_events')
      .select('*')
      .eq('id', input.branchId)
      .eq('actor_id', storeOwnerId)
      .eq('action', 'seller_store_branch')
      .maybeSingle()

    if (!branchEv) return { error: 'Branch not found.' }
    const meta = (branchEv.metadata || {}) as Record<string, unknown>
    const stockMap = {
      ...((meta.stockByProduct as Record<
        string,
        { quantity: number; lowStockThreshold: number }
      >) || {}),
    }

    const qty = Math.max(0, Math.floor(Number(input.quantity || 0)))
    const threshold = Math.max(0, Math.floor(Number(input.lowStockThreshold || 2)))

    stockMap[input.productId] = { quantity: qty, lowStockThreshold: threshold }

    await adminDb
      .from('audit_events')
      .update({
        metadata: { ...meta, stockByProduct: stockMap, updatedAt: new Date().toISOString() },
      })
      .eq('id', input.branchId)

    await logTeamActivity(
      adminDb,
      storeOwnerId,
      user.id,
      profile.full_name || profile.business_name || 'Seller',
      `Set branch "${String(meta.name)}" stock for product ${input.productId.slice(0, 8)} to ${qty} unit(s)`,
      'inventory'
    )

    revalidatePath('/seller/branches')
    return { success: true }
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : 'Failed to update branch stock.' }
  }
}

export async function initiateStockTransferAction(input: {
  fromBranchId: string
  toBranchId: string
  productId: string
  productTitle: string
  quantity: number
  note?: string
}): Promise<{ success?: boolean; error?: string }> {
  try {
    const { user, profile, adminDb, storeOwnerId } =
      await assertSellerStoreAccess('manage_inventory', 'pro_max')

    if (!input.fromBranchId || !input.toBranchId || input.fromBranchId === input.toBranchId) {
      return { error: 'Select two distinct branches for a stock transfer.' }
    }
    const qty = Math.floor(Number(input.quantity || 0))
    if (qty <= 0) return { error: 'Transfer quantity must be at least 1.' }

    const { data: branches } = await adminDb
      .from('audit_events')
      .select('id, metadata')
      .in('id', [input.fromBranchId, input.toBranchId])
      .eq('actor_id', storeOwnerId)
      .eq('action', 'seller_store_branch')

    const fromBranch = (branches || []).find((b) => b.id === input.fromBranchId)
    const toBranch = (branches || []).find((b) => b.id === input.toBranchId)
    if (!fromBranch || !toBranch) return { error: 'One or both branches could not be found.' }

    const fromMeta = (fromBranch.metadata || {}) as Record<string, unknown>
    const toMeta = (toBranch.metadata || {}) as Record<string, unknown>
    const fromStock = (fromMeta.stockByProduct as Record<string, { quantity: number }>) || {}
    const available = Number(fromStock[input.productId]?.quantity || 0)
    if (available < qty) {
      return {
        error: `Insufficient branch stock in ${String(fromMeta.name)} (${available} available).`,
      }
    }

    await adminDb.from('audit_events').insert({
      actor_id: storeOwnerId,
      action: 'seller_branch_stock_transfer',
      target_type: 'stock_transfer',
      target_id: input.productId,
      result: 'pending',
      metadata: {
        fromBranchId: input.fromBranchId,
        fromBranchName: String(fromMeta.name || 'Origin Branch'),
        toBranchId: input.toBranchId,
        toBranchName: String(toMeta.name || 'Destination Branch'),
        productId: input.productId,
        productTitle: input.productTitle,
        quantity: qty,
        note: (input.note || '').trim(),
        initiatedBy: profile.full_name || profile.business_name || 'Seller',
      },
    })

    await logTeamActivity(
      adminDb,
      storeOwnerId,
      user.id,
      profile.full_name || profile.business_name || 'Seller',
      `Initiated transfer of ${qty}x ${input.productTitle} from ${String(fromMeta.name)} to ${String(toMeta.name)}`,
      'inventory'
    )

    revalidatePath('/seller/branches')
    return { success: true }
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : 'Failed to initiate stock transfer.' }
  }
}

export async function confirmStockTransferReceiptAction(
  transferId: string
): Promise<{ success?: boolean; error?: string }> {
  try {
    const { user, profile, adminDb, storeOwnerId } =
      await assertSellerStoreAccess('manage_inventory', 'pro_max')

    const { data: transferEv } = await adminDb
      .from('audit_events')
      .select('*')
      .eq('id', transferId)
      .eq('actor_id', storeOwnerId)
      .eq('action', 'seller_branch_stock_transfer')
      .maybeSingle()

    if (!transferEv) return { error: 'Transfer record not found.' }
    if (transferEv.result !== 'pending') {
      return { error: 'This stock transfer has already been processed.' }
    }

    const tMeta = (transferEv.metadata || {}) as Record<string, unknown>
    const fromId = String(tMeta.fromBranchId || '')
    const toId = String(tMeta.toBranchId || '')
    const prodId = String(tMeta.productId || '')
    const qty = Number(tMeta.quantity || 0)

    const { data: branches } = await adminDb
      .from('audit_events')
      .select('*')
      .in('id', [fromId, toId])
      .eq('actor_id', storeOwnerId)
      .eq('action', 'seller_store_branch')

    const fromB = (branches || []).find((b) => b.id === fromId)
    const toB = (branches || []).find((b) => b.id === toId)
    if (!fromB || !toB) return { error: 'Branches for this transfer no longer exist.' }

    const fromMeta = (fromB.metadata || {}) as Record<string, unknown>
    const toMeta = (toB.metadata || {}) as Record<string, unknown>
    const fromMap = {
      ...((fromMeta.stockByProduct as Record<
        string,
        { quantity: number; lowStockThreshold: number }
      >) || {}),
    }
    const toMap = {
      ...((toMeta.stockByProduct as Record<
        string,
        { quantity: number; lowStockThreshold: number }
      >) || {}),
    }

    const currentFrom = Number(fromMap[prodId]?.quantity || 0)
    if (currentFrom < qty) {
      return { error: `Origin branch only has ${currentFrom} unit(s) left.` }
    }

    fromMap[prodId] = {
      quantity: currentFrom - qty,
      lowStockThreshold: fromMap[prodId]?.lowStockThreshold ?? 2,
    }
    toMap[prodId] = {
      quantity: Number(toMap[prodId]?.quantity || 0) + qty,
      lowStockThreshold: toMap[prodId]?.lowStockThreshold ?? 2,
    }

    const now = new Date().toISOString()
    await Promise.all([
      adminDb
        .from('audit_events')
        .update({ metadata: { ...fromMeta, stockByProduct: fromMap, updatedAt: now } })
        .eq('id', fromId),
      adminDb
        .from('audit_events')
        .update({ metadata: { ...toMeta, stockByProduct: toMap, updatedAt: now } })
        .eq('id', toId),
      adminDb
        .from('audit_events')
        .update({
          result: 'confirmed',
          metadata: { ...tMeta, confirmedAt: now, confirmedBy: user.id },
        })
        .eq('id', transferId),
    ])

    await logTeamActivity(
      adminDb,
      storeOwnerId,
      user.id,
      profile.full_name || profile.business_name || 'Seller',
      `Confirmed receipt of ${qty}x ${String(tMeta.productTitle)} at ${String(tMeta.toBranchName)}`,
      'inventory'
    )

    revalidatePath('/seller/branches')
    return { success: true }
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : 'Failed to confirm transfer.' }
  }
}

export async function assignOrderToBranchAction(
  orderId: string,
  branchId: string,
  branchName: string
): Promise<{ success?: boolean; error?: string }> {
  try {
    const { user, profile, adminDb, storeOwnerId } =
      await assertSellerStoreAccess('manage_orders', 'pro_max')

    const { data: order } = await adminDb
      .from('orders')
      .select('id, seller_id')
      .eq('id', orderId)
      .maybeSingle()

    if (!order || order.seller_id !== storeOwnerId) {
      return { error: 'Order not found or access denied.' }
    }

    await adminDb.from('audit_events').insert({
      actor_id: storeOwnerId,
      action: 'seller_order_branch_assignment',
      target_type: 'order',
      target_id: orderId,
      result: branchId,
      metadata: { branchId, branchName, assignedBy: user.id },
    })

    await logTeamActivity(
      adminDb,
      storeOwnerId,
      user.id,
      profile.full_name || profile.business_name || 'Seller',
      `Assigned order #${orderId.slice(0, 8)} to branch "${branchName}"`,
      'order'
    )

    revalidatePath('/seller/branches')
    return { success: true }
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : 'Failed to assign branch.' }
  }
}

/* =========================================================================
   3. ADVANCED PROMOTION SCHEDULER (Spec §4 — Integrated with /checkout!)
   ========================================================================= */
export async function createScheduledPromotionAction(input: {
  title: string
  type: ScheduledPromotion['type']
  promoCode?: string
  discountType: 'percentage' | 'fixed'
  discountValue: number
  bundlePrice?: number | null
  productIds: string[]
  startAt: string
  endAt: string
  maxUses?: number | null
  minOrderAmount?: number | null
}): Promise<{ success?: boolean; error?: string }> {
  try {
    const { user, profile, adminDb, storeOwnerId } =
      await assertSellerStoreAccess('manage_promotions')

    if (!input.title.trim()) return { error: 'Campaign title is required.' }
    const startMs = new Date(input.startAt).getTime()
    const endMs = new Date(input.endAt).getTime()
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
      return { error: 'End date/time must be strictly after the start date/time.' }
    }

    const discountValue = Number(input.discountValue || 0)
    if (input.type !== 'bundle' && discountValue <= 0) {
      return { error: 'Discount value must be greater than zero.' }
    }
    if (input.discountType === 'percentage' && discountValue > 75) {
      return { error: 'Percentage discounts cannot exceed 75% under marketplace policy.' }
    }

    const cleanCode = input.promoCode
      ? input.promoCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '')
      : null
    if (input.type === 'promo_code' && (!cleanCode || cleanCode.length < 3)) {
      return { error: 'Promo code must be at least 3 letters/numbers (e.g. ABUJA10).' }
    }

    // Conflict detection against existing active/scheduled promotions
    const { data: existingPromos } = await adminDb
      .from('audit_events')
      .select('id, result, metadata')
      .eq('actor_id', storeOwnerId)
      .eq('action', 'seller_scheduled_promotion')
      .neq('result', 'cancelled')
      .limit(100)

    for (const ep of existingPromos || []) {
      const m = (ep.metadata || {}) as Record<string, unknown>
      const eStart = new Date(String(m.start_at || '')).getTime()
      const eEnd = new Date(String(m.end_at || '')).getTime()
      const overlaps = startMs < eEnd && endMs > eStart
      if (!overlaps) continue

      if (cleanCode && String(m.promo_code || '').toUpperCase() === cleanCode) {
        return {
          error: `Conflicting rule: Promo code "${cleanCode}" is already scheduled during this period.`,
        }
      }

      const existingIds = Array.isArray(m.product_ids) ? m.product_ids.map(String) : []
      if (
        input.type === 'limited_time' &&
        m.type === 'limited_time' &&
        input.productIds.some((pid) => existingIds.includes(pid))
      ) {
        return {
          error: `Conflicting rule: "${String(m.title)}" already schedules a limited-time discount on one of these products during this window.`,
        }
      }
    }

    const nowMs = Date.now()
    const initialStatus = startMs <= nowMs && endMs > nowMs ? 'active' : 'scheduled'

    await adminDb.from('audit_events').insert({
      actor_id: storeOwnerId,
      action: 'seller_scheduled_promotion',
      target_type: 'promotion',
      target_id: cleanCode || storeOwnerId,
      result: initialStatus,
      metadata: {
        title: input.title.trim(),
        type: input.type,
        promo_code: cleanCode,
        discount_type: input.discountType,
        discount_value: discountValue,
        bundle_price: input.bundlePrice || null,
        product_ids: input.productIds || [],
        start_at: new Date(startMs).toISOString(),
        end_at: new Date(endMs).toISOString(),
        max_uses: input.maxUses || null,
        min_order_amount: input.minOrderAmount || 0,
        seller_id: storeOwnerId,
        seller_name: profile.business_name || profile.full_name || 'Seller Store',
      },
    })

    await logTeamActivity(
      adminDb,
      storeOwnerId,
      user.id,
      profile.full_name || profile.business_name || 'Seller',
      `Scheduled promotion "${input.title.trim()}" (${input.type}${cleanCode ? ` • ${cleanCode}` : ''})`,
      'promotion'
    )

    revalidatePath('/seller/promotions/scheduler')
    revalidatePath('/seller/promotions')
    revalidatePath('/deals')
    return { success: true }
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : 'Failed to schedule promotion.' }
  }
}

export async function cancelScheduledPromotionAction(
  promoId: string
): Promise<{ success?: boolean; error?: string }> {
  try {
    const { user, profile, adminDb, storeOwnerId } =
      await assertSellerStoreAccess('manage_promotions')

    await adminDb
      .from('audit_events')
      .update({ result: 'cancelled' })
      .eq('id', promoId)
      .eq('actor_id', storeOwnerId)
      .eq('action', 'seller_scheduled_promotion')

    await logTeamActivity(
      adminDb,
      storeOwnerId,
      user.id,
      profile.full_name || profile.business_name || 'Seller',
      `Cancelled scheduled promotion ${promoId.slice(0, 8)}`,
      'promotion'
    )

    revalidatePath('/seller/promotions/scheduler')
    revalidatePath('/deals')
    return { success: true }
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : 'Could not cancel promotion.' }
  }
}

/* =========================================================================
   4. QUICK INVENTORY EDIT, OFFLINE BUYING REQUESTS & REVIEWS
   ========================================================================= */
export async function quickUpdateProductAction(input: {
  productId: string
  price: number
  stockQuantity: number
  lowStockThreshold?: number
  status: 'published' | 'draft' | 'hidden'
}): Promise<{ success?: boolean; error?: string }> {
  try {
    const { user, profile, adminDb, storeOwnerId } =
      await assertSellerStoreAccess('manage_inventory')

    const price = Math.round(Number(input.price || 0))
    const stockQuantity = Math.max(0, Math.floor(Number(input.stockQuantity || 0)))
    const lowStockThreshold =
      input.lowStockThreshold !== undefined
        ? Math.max(1, Math.min(50, Math.floor(Number(input.lowStockThreshold || 2))))
        : undefined
    if (price <= 0) return { error: 'Price must be greater than zero.' }

    const { data: prod } = await adminDb
      .from('products')
      .select('id, seller_id, title, price, specs')
      .eq('id', input.productId)
      .maybeSingle()

    if (!prod || prod.seller_id !== storeOwnerId) {
      return { error: 'Product not found or access denied.' }
    }

    const now = new Date().toISOString()
    const nextSpecs: Record<string, unknown> = {
      ...((prod.specs as Record<string, unknown> | null) || {}),
      stock_quantity: stockQuantity,
      last_stock_change_at: now,
      last_stock_change_source: `inventory_edit:${user.id}`,
    }
    if (lowStockThreshold !== undefined) {
      nextSpecs.low_stock_threshold = lowStockThreshold
    }

    await adminDb
      .from('products')
      .update({
        price,
        specs: nextSpecs,
        status: input.status,
        updated_at: now,
      })
      .eq('id', input.productId)
      .eq('seller_id', storeOwnerId)

    await logTeamActivity(
      adminDb,
      storeOwnerId,
      user.id,
      profile.full_name || profile.business_name || 'Seller',
      `Updated ${prod.title}: ₦${price.toLocaleString()} / ${stockQuantity} in stock (${input.status})`,
      'inventory'
    )

    revalidatePath('/seller/inventory')
    revalidatePath('/seller/listings')
    revalidatePath(`/products/${input.productId}`)
    return { success: true }
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : 'Failed to update product.' }
  }
}

export async function respondToBuyingRequestAction(input: {
  requestId: string
  decision: 'accepted' | 'declined'
}): Promise<{ success?: boolean; error?: string }> {
  try {
    const { user, profile, adminDb, storeOwnerId } =
      await assertSellerStoreAccess('manage_orders')

    const { data: req } = await adminDb
      .from('buying_requests')
      .select('id, seller_id')
      .eq('id', input.requestId)
      .maybeSingle()

    if (!req || req.seller_id !== storeOwnerId) {
      return { error: 'Buying request not found or access denied.' }
    }

    await adminDb
      .from('buying_requests')
      .update({
        status: input.decision,
        updated_at: new Date().toISOString(),
      })
      .eq('id', input.requestId)

    await logTeamActivity(
      adminDb,
      storeOwnerId,
      user.id,
      profile.full_name || profile.business_name || 'Seller',
      `${input.decision === 'accepted' ? 'Accepted' : 'Declined'} offline buying request ${input.requestId.slice(0, 8)}`,
      'order'
    )

    revalidatePath('/seller/orders')
    return { success: true }
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : 'Failed to update request.' }
  }
}

export async function replyToSellerReviewAction(input: {
  reviewKey: string
  replyText: string
}): Promise<{ success?: boolean; error?: string }> {
  try {
    const { profile, adminDb, storeOwnerId } =
      await assertSellerStoreAccess('manage_enquiries')

    if (!input.replyText.trim()) return { error: 'Reply text cannot be empty.' }

    await adminDb.from('audit_events').insert({
      actor_id: storeOwnerId,
      action: 'seller_review_reply',
      target_type: 'review',
      target_id: input.reviewKey,
      result: 'published',
      metadata: {
        replyText: input.replyText.trim().slice(0, 1000),
        repliedBy: profile.business_name || profile.full_name || 'Seller',
        repliedAt: new Date().toISOString(),
      },
    })

    invalidateSellerReputationCache(storeOwnerId)

    revalidatePath('/seller/reviews')
    revalidatePath(`/sellers/${storeOwnerId}`)
    revalidatePath('/sellers')
    return { success: true }
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : 'Could not publish reply.' }
  }
}
