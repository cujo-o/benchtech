'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import {
  getAdminDb,
  isAdminProfile,
  isDelivererProfile,
} from '@/lib/supabase/admin'
import { getPlatformPolicyConfig } from '@/lib/platformSettings'
import { sendOrderStatusNotificationEmail } from '@/lib/notifications/orderEmail'
import { computeSellerReputation } from '@/lib/reputation/engine'

async function getAuthedContext() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) throw new Error('Authentication required.')

  const adminDb = getAdminDb()
  const { data: profile } = await adminDb
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle()

  return {
    user,
    profile,
    adminDb,
    isAdmin: isAdminProfile(profile),
    isDeliverer: isDelivererProfile(profile),
  }
}

/**
 * Spec §7: Delivery Person Go Online / Offline Toggle
 */
export async function toggleDeliveryOnlineStatusAction(
  nextOnline: boolean
): Promise<{ success?: boolean; online?: boolean; error?: string }> {
  try {
    const { user, adminDb, isDeliverer } = await getAuthedContext()
    if (!isDeliverer) {
      return { error: 'Delivery partner privileges required.' }
    }

    await adminDb.from('audit_events').insert({
      actor_id: user.id,
      action: 'courier_availability_changed',
      target_type: 'courier',
      target_id: user.id,
      result: nextOnline ? 'online' : 'offline',
      metadata: { online: nextOnline, changed_at: new Date().toISOString() },
    })

    revalidatePath('/delivery')
    revalidatePath('/admin/deliveries')
    return { success: true, online: nextOnline }
  } catch (err: unknown) {
    return {
      error:
        err instanceof Error ? err.message : 'Could not update online status.',
    }
  }
}

/**
 * Spec §4 & §5: Seller Pre-Dispatch Evidence & Ready for Pickup
 * Strict ownership check: only the order's seller or an admin may dispatch.
 * Never returns the buyer's secret handover OTP to the seller.
 */
export async function createDeliveryJobFromOrder(
  arg1: unknown,
  arg2?: Record<string, unknown>
): Promise<{
  success?: boolean
  error?: string
  jobNumber?: string
  deliveryRef?: string
  deliveryId?: string
  orderId?: string
}> {
  try {
    const { user, profile, adminDb, isAdmin } = await getAuthedContext()

    let orderId = ''
    let pickupAddress = ''
    let notes = ''
    let courierName = ''
    let courierPhone = ''
    let serialImei = ''
    let conditionSummary = ''
    let preDispatchPhotos: string[] = []
    let packagingPhotoUrl = ''

    const parseArray = (val: unknown): string[] => {
      if (Array.isArray(val)) return val.map(String).filter(Boolean)
      if (typeof val === 'string' && val.trim()) {
        try {
          const parsed = JSON.parse(val)
          if (Array.isArray(parsed)) return parsed.map(String).filter(Boolean)
        } catch {
          return val
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        }
      }
      return []
    }

    if (typeof arg1 === 'string') {
      orderId = arg1
      if (arg2 && typeof arg2 === 'object') {
        pickupAddress = String(arg2.pickupAddress || arg2.pickup_address || '')
        notes = String(arg2.notes || arg2.sellerNotes || '')
        courierName = String(arg2.courierName || arg2.riderName || '')
        courierPhone = String(arg2.courierPhone || arg2.riderPhone || '')
        serialImei = String(arg2.serialImei || arg2.serial_imei || '')
        conditionSummary = String(arg2.conditionSummary || arg2.condition_notes || '')
        preDispatchPhotos = parseArray(arg2.preDispatchPhotos || arg2.product_photos)
        packagingPhotoUrl = String(arg2.packagingPhotoUrl || arg2.packaging_photo || '')
      }
    } else if (arg1 instanceof FormData) {
      orderId = String(arg1.get('orderId') || arg1.get('order_id') || '')
      pickupAddress = String(
        arg1.get('pickupAddress') || arg1.get('pickup_address') || ''
      )
      notes = String(arg1.get('notes') || arg1.get('sellerNotes') || '')
      courierName = String(arg1.get('courierName') || arg1.get('riderName') || '')
      courierPhone = String(arg1.get('courierPhone') || arg1.get('riderPhone') || '')
      serialImei = String(arg1.get('serialImei') || '')
      conditionSummary = String(arg1.get('conditionSummary') || '')
      preDispatchPhotos = parseArray(arg1.get('preDispatchPhotos'))
      packagingPhotoUrl = String(arg1.get('packagingPhotoUrl') || '')
    } else if (arg1 && typeof arg1 === 'object') {
      const obj = arg1 as Record<string, unknown>
      orderId = String(obj.orderId || obj.order_id || obj.id || '')
      pickupAddress = String(obj.pickupAddress || obj.pickup_address || '')
      notes = String(obj.notes || obj.sellerNotes || '')
      courierName = String(obj.courierName || obj.riderName || '')
      courierPhone = String(obj.courierPhone || obj.riderPhone || '')
      serialImei = String(obj.serialImei || obj.serial_imei || '')
      conditionSummary = String(obj.conditionSummary || obj.condition_notes || '')
      preDispatchPhotos = parseArray(obj.preDispatchPhotos || obj.product_photos)
      packagingPhotoUrl = String(obj.packagingPhotoUrl || obj.packaging_photo || '')
    }

    if (!orderId) {
      return { error: 'Order ID is required to mark ready for pickup.' }
    }

    const { data: existingOrder } = await adminDb
      .from('orders')
      .select('*')
      .eq('id', orderId)
      .maybeSingle()

    if (!existingOrder) {
      return { error: 'Order not found.' }
    }

    if (existingOrder.seller_id !== user.id && !isAdmin) {
      return { error: 'Forbidden: Only the assigned seller can dispatch this order.' }
    }

    if (
      existingOrder.order_status === 'cancelled' ||
      existingOrder.order_status === 'refunded'
    ) {
      return { error: 'Cannot dispatch a cancelled or refunded order.' }
    }

    const generatedOtp =
      existingOrder.delivery_otp ||
      Math.floor(100000 + Math.random() * 900000).toString()

    const jobNumber =
      existingOrder.order_number || `SB-${orderId.slice(0, 8).toUpperCase()}`
    const deliveryRef = `DL-${orderId.replace(/-/g, '').slice(0, 6).toUpperCase()}`
    const now = new Date().toISOString()

    await adminDb
      .from('orders')
      .update({
        delivery_status: 'dispatched',
        order_status: 'dispatched',
        delivery_otp: generatedOtp,
        courier_name: courierName || existingOrder.courier_name || null,
        courier_phone: courierPhone || existingOrder.courier_phone || null,
        updated_at: now,
      })
      .eq('id', orderId)

    await adminDb.from('audit_events').insert({
      actor_id: user.id,
      action: 'READY_FOR_PICKUP',
      target_type: 'order',
      target_id: orderId,
      result: 'ready_for_pickup',
      metadata: {
        order_number: jobNumber,
        delivery_ref: deliveryRef,
        payment_reference: existingOrder.payment_reference || null,
        pickup_address:
          pickupAddress || profile?.street_address || profile?.district || 'Abuja',
        seller_notes: notes || null,
        courier_name: courierName || null,
        courier_phone: courierPhone || null,
        pre_dispatch_evidence: {
          serial_imei: serialImei || null,
          condition_summary: conditionSummary || null,
          product_photos: preDispatchPhotos,
          packaging_photo_url: packagingPhotoUrl || null,
          captured_at: now,
        },
      },
    })

    if (existingOrder.buyer_id) {
      await sendOrderStatusNotificationEmail({
        recipientUserId: existingOrder.buyer_id,
        orderId,
        orderNumber: jobNumber,
        event: 'dispatched',
        subject: `Order ${jobNumber} Dispatched — Inspect Before Sharing OTP`,
        headline: 'Your Order Has Been Dispatched',
        summary:
          'The seller has prepared and dispatched your device. Please inspect the hardware against the recorded specifications on arrival before sharing your 6-digit Handover OTP with the courier.',
        ctaPath: `/orders/${orderId}`,
        ctaLabel: 'Track Order & View Handover OTP',
        details: [
          { label: 'Delivery Reference', value: deliveryRef },
          ...(courierName ? [{ label: 'Courier', value: courierName }] : []),
        ],
      })
    }

    revalidatePath('/seller/orders')
    revalidatePath('/seller/dashboard')
    revalidatePath('/delivery')
    revalidatePath('/admin/deliveries')
    revalidatePath('/admin/orders')
    revalidatePath(`/admin/orders/${orderId}`)
    revalidatePath('/orders')
    revalidatePath(`/orders/${orderId}`)

    return {
      success: true,
      jobNumber,
      deliveryRef,
      deliveryId: orderId,
      orderId,
    }
  } catch (err: unknown) {
    return {
      error: err instanceof Error ? err.message : 'Failed to dispatch order.',
    }
  }
}

/**
 * Spec §6 & §8: Courier Accepts & Claims Assigned Delivery Job
 */
export async function claimDeliveryOrderAction(
  orderId: string
): Promise<{ success?: boolean; error?: string }> {
  try {
    const { user, profile, adminDb, isDeliverer, isAdmin } =
      await getAuthedContext()

    if (!isDeliverer) {
      return { error: 'Forbidden: Only authorized delivery partners can claim runs.' }
    }

    const { data: order } = await adminDb
      .from('orders')
      .select('id, order_number, payment_reference, courier_id, delivery_status')
      .eq('id', orderId)
      .maybeSingle()

    if (!order) return { error: 'Order not found.' }
    if (order.delivery_status === 'verified') {
      return { error: 'This delivery has already been completed.' }
    }
    if (order.courier_id && order.courier_id !== user.id && !isAdmin) {
      return { error: 'This delivery run has already been claimed by another courier.' }
    }

    const now = new Date().toISOString()
    const courierName =
      profile?.full_name || profile?.business_name || 'BenchTech Courier'
    const deliveryRef = `DL-${orderId.replace(/-/g, '').slice(0, 6).toUpperCase()}`

    await adminDb
      .from('orders')
      .update({
        courier_id: user.id,
        courier_name: courierName,
        courier_phone: profile?.phone || null,
        delivery_status: 'dispatched',
        updated_at: now,
      })
      .eq('id', orderId)


    await adminDb.from('audit_events').insert({
      actor_id: user.id,
      action: 'DELIVERY_ASSIGNED',
      target_type: 'order',
      target_id: orderId,
      result: 'pickup_pending',
      metadata: {
        delivery_ref: deliveryRef,
        order_number: order.order_number,
        payment_reference: order.payment_reference,
        courier_id: user.id,
        courier_name: courierName,
        courier_phone: profile?.phone || null,
      },
    })

    revalidatePath('/delivery')
    revalidatePath('/admin/deliveries')
    revalidatePath('/admin/orders')
    revalidatePath(`/admin/orders/${orderId}`)
    revalidatePath(`/orders/${orderId}`)
    return { success: true }
  } catch (err: unknown) {
    return {
      error: err instanceof Error ? err.message : 'Failed to claim delivery.',
    }
  }
}

/**
 * Spec §9, §10 & §11: Confirm Pickup from Seller + Capture Pickup Evidence -> Transition to IN_TRANSIT
 */
export async function confirmPickupWithEvidenceAction(input: {
  orderId: string
  packagePhotoUrl?: string
  packageSealNote?: string
  sellerConfirmed?: boolean
}): Promise<{ success?: boolean; error?: string }> {
  try {
    const { user, profile, adminDb, isDeliverer, isAdmin } =
      await getAuthedContext()
    if (!isDeliverer) {
      return { error: 'Forbidden: Authorized delivery partner required.' }
    }

    const orderId = (input.orderId || '').trim()
    if (!orderId) return { error: 'Order ID is required.' }

    const { data: order } = await adminDb
      .from('orders')
      .select('id, order_number, payment_reference, courier_id, delivery_status')
      .eq('id', orderId)
      .maybeSingle()

    if (!order) return { error: 'Order not found.' }
    if (order.courier_id && order.courier_id !== user.id && !isAdmin) {
      return { error: 'You are not assigned to this delivery run.' }
    }

    const now = new Date().toISOString()
    const courierName =
      profile?.full_name || profile?.business_name || 'BenchTech Courier'
    const deliveryRef = `DL-${orderId.replace(/-/g, '').slice(0, 6).toUpperCase()}`

    await adminDb
      .from('orders')
      .update({
        courier_id: order.courier_id || user.id,
        courier_name: courierName,
        courier_phone: profile?.phone || null,
        delivery_status: 'dispatched',
        order_status: 'in_transit',
        updated_at: now,
      })
      .eq('id', orderId)


    await adminDb.from('audit_events').insert([
      {
        actor_id: user.id,
        action: 'PICKUP_EVIDENCE_SUBMITTED',
        target_type: 'order',
        target_id: orderId,
        result: 'in_transit',
        metadata: {
          delivery_ref: deliveryRef,
          order_number: order.order_number,
          courier_name: courierName,
          package_photo_url: input.packagePhotoUrl || null,
          package_seal_note: input.packageSealNote || 'Package verified at pickup',
          seller_confirmed: Boolean(input.sellerConfirmed),
          captured_at: now,
        },
      },
      {
        actor_id: user.id,
        action: 'IN_TRANSIT',
        target_type: 'order',
        target_id: orderId,
        result: 'in_transit',
        metadata: { delivery_ref: deliveryRef, courier_name: courierName },
      },
    ])

    revalidatePath('/delivery')
    revalidatePath('/admin/deliveries')
    revalidatePath('/admin/orders')
    revalidatePath(`/admin/orders/${orderId}`)
    revalidatePath('/orders')
    revalidatePath(`/orders/${orderId}`)
    return { success: true }
  } catch (err: unknown) {
    return {
      error: err instanceof Error ? err.message : 'Could not confirm pickup.',
    }
  }
}

/**
 * Spec §12: Mark Arrived at Buyer Location
 */
export async function markDeliveryArrivedAction(
  orderId: string
): Promise<{ success?: boolean; error?: string }> {
  try {
    const { user, profile, adminDb, isDeliverer, isAdmin } =
      await getAuthedContext()
    if (!isDeliverer) {
      return { error: 'Forbidden: Authorized delivery partner required.' }
    }

    const { data: order } = await adminDb
      .from('orders')
      .select('id, courier_id, delivery_status')
      .eq('id', orderId)
      .maybeSingle()

    if (!order) return { error: 'Order not found.' }
    if (order.courier_id && order.courier_id !== user.id && !isAdmin) {
      return { error: 'You are not assigned to this delivery run.' }
    }

    const now = new Date().toISOString()
    await adminDb
      .from('orders')
      .update({
        delivery_status: 'evidence_received',
        order_status: 'arrived',
        updated_at: now,
      })
      .eq('id', orderId)


    await adminDb.from('audit_events').insert({
      actor_id: user.id,
      action: 'ARRIVED',
      target_type: 'order',
      target_id: orderId,
      result: 'arrived',
      metadata: {
        courier_name: profile?.full_name || 'Courier',
        arrived_at: now,
      },
    })

    revalidatePath('/delivery')
    revalidatePath(`/orders/${orderId}`)
    revalidatePath(`/admin/orders/${orderId}`)
    return { success: true }
  } catch (err: unknown) {
    return {
      error: err instanceof Error ? err.message : 'Could not update arrival.',
    }
  }
}

/**
 * Spec §13, §14, §15, §23 & Final Clarification:
 * Verify Approved Delivery Proof (strict OTP required — NO blank OTP bypass!),
 * start configurable Buyer Protection window for Seller Payout,
 * and record separate payable Delivery Partner Earning (decoupled from buyer protection!).
 */
export async function verifyDeliveryHandoverAction(formData: FormData): Promise<{
  success?: boolean
  error?: string
  partnerEarning?: number
}> {
  try {
    const { user, profile, adminDb, isDeliverer, isAdmin } =
      await getAuthedContext()

    if (!isDeliverer) {
      return { error: 'Forbidden: Only authorized delivery partners can verify delivery proof.' }
    }

    const orderId = String(formData.get('orderId') || '').trim()
    const enteredOtp = String(formData.get('otp') || '').trim()
    const deliveryPhotoUrl = String(formData.get('deliveryPhotoUrl') || '').trim()
    const recipientSignature = String(
      formData.get('recipientSignature') || ''
    ).trim()

    if (!orderId) {
      return { error: 'Order ID is required.' }
    }

    const [{ data: order }, policy, { data: checkoutEvent }] = await Promise.all([
      adminDb.from('orders').select('*').eq('id', orderId).maybeSingle(),
      getPlatformPolicyConfig(),
      adminDb
        .from('audit_events')
        .select('metadata')
        .eq('target_id', orderId)
        .eq('action', 'order_checkout_completed')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ])

    if (!order) {
      return { error: 'Order not found.' }
    }

    if (order.delivery_status === 'verified') {
      return { error: 'Delivery proof has already been verified for this order.' }
    }

    if (order.courier_id && order.courier_id !== user.id && !isAdmin) {
      return { error: 'Only the assigned courier can complete this handover.' }
    }

    const expectedOtp = String(
      order.delivery_otp || order.otp_code || order.handover_otp || ''
    ).trim()

    // Spec §13 & §28: NEVER verify delivery without approved proof!
    if (!expectedOtp) {
      return {
        error:
          'No buyer handover OTP exists on this order. Ask the seller/admin to generate a valid dispatch job first.',
      }
    }

    const isValidOtp = enteredOtp === expectedOtp
    const isAdminOverride = isAdmin && enteredOtp.toUpperCase() === 'ADMIN'

    if (!isValidOtp && !isAdminOverride) {
      return {
        error:
          'Invalid 6-digit Handover OTP. Ask the buyer for the OTP shown on their order page after inspection.',
      }
    }

    if (policy.approvedProofMethod === 'otp_and_photo' && !deliveryPhotoUrl) {
      return {
        error:
          'Platform policy requires a handover photo alongside the 6-digit buyer OTP.',
      }
    }

    const now = new Date()
    const protectionDays = Number(
      order.protection_days || policy.buyerProtectionDays || 3
    )
    const protectionEnds = new Date(
      now.getTime() + protectionDays * 24 * 60 * 60 * 1000
    ).toISOString()

    const delivererId = order.courier_id || user.id
    const delivererName =
      order.courier_name ||
      profile?.full_name ||
      profile?.business_name ||
      'Authorized Deliverer'
    const delivererPhone = order.courier_phone || profile?.phone || null
    const deliveryRef = `DL-${orderId.replace(/-/g, '').slice(0, 6).toUpperCase()}`

    // Compute Delivery Partner Earning (Spec §22, §23 & FINAL BUSINESS RULE: decoupled from seller payout!)
    const checkoutMeta = (checkoutEvent?.metadata || {}) as Record<string, unknown>
    const deliveryFee =
      order.delivery_method === 'pickup'
        ? 0
        : Number(checkoutMeta.delivery_fee ?? policy.deliveryFeeNaira)
    const partnerEarning =
      Number(checkoutMeta.delivery_partner_earning) ||
      (deliveryFee > 0
        ? Math.round((deliveryFee * policy.deliveryPartnerSplitPercent) / 100)
        : 0)

    // Official T1 / T2 / T3 Seller Settlement Tier Evaluation (NO T0, NO rolling reserves)
    const sellerRep = order.seller_id
      ? await computeSellerReputation(order.seller_id).catch(() => null)
      : null
    const sellerTier = sellerRep?.tier || 'T1'
    const immediatePct = sellerRep?.tierDef.immediatePercent ?? 0 // T1: 0%, T2: 50%, T3: 100%
    const totalSellerPayout = Math.max(0, Number(order.seller_payout || 0))
    const immediateReleaseAmount = Math.round((totalSellerPayout * immediatePct) / 100)
    const heldRemainingAmount = Math.max(0, totalSellerPayout - immediateReleaseAmount)
    const nextPayoutStatus = immediatePct >= 100 ? 'paid' : 'on_hold'

    await adminDb
      .from('orders')
      .update({
        delivery_status: 'verified',
        order_status: 'delivered',
        payout_status: nextPayoutStatus,
        early_payout_eligible: immediatePct > 0,
        early_payout_claimed: immediatePct > 0,
        early_payout_percentage: immediatePct,
        delivered_at: now.toISOString(),
        delivery_verified_at: now.toISOString(),
        protection_days: protectionDays,
        protection_ends_at: protectionEnds,
        courier_id: delivererId,
        courier_name: delivererName,
        courier_phone: delivererPhone,
        updated_at: now.toISOString(),
      })
      .eq('id', orderId)

    // Credit immediate T2 (50%) or T3 (100%) seller release & refresh cached trust_score
    if (order.seller_id) {
      const { data: sellerProf } = await adminDb
        .from('profiles')
        .select('available_payout')
        .eq('id', order.seller_id)
        .maybeSingle()

      const profUpdates: Record<string, unknown> = {
        updated_at: now.toISOString(),
      }
      if (sellerRep) {
        profUpdates.trust_score = sellerRep.score
      }
      if (immediateReleaseAmount > 0) {
        profUpdates.available_payout =
          Number(sellerProf?.available_payout || 0) + immediateReleaseAmount
      }
      await adminDb.from('profiles').update(profUpdates).eq('id', order.seller_id)
    }

    // Standardized Spec §26 event sequence + Delivery Partner Payable Earning + T2/T3 settlement audit
    await adminDb.from('audit_events').insert([
      {
        actor_id: user.id,
        action: 'DELIVERY_PROOF_SUBMITTED',
        target_type: 'order',
        target_id: orderId,
        result: 'submitted',
        metadata: {
          delivery_ref: deliveryRef,
          proof_method: isAdminOverride ? 'admin_override' : policy.approvedProofMethod,
          otp_verified: isValidOtp,
          delivery_photo_url: deliveryPhotoUrl || null,
          recipient_signature: recipientSignature || null,
          courier_name: delivererName,
          submitted_at: now.toISOString(),
        },
      },
      {
        actor_id: user.id,
        action: 'courier_verified_delivery_handover',
        target_type: 'order',
        target_id: orderId,
        result: 'verified',
        metadata: {
          event: 'DELIVERY_VERIFIED',
          delivery_ref: deliveryRef,
          courier_id: delivererId,
          courier_name: delivererName,
          courier_phone: delivererPhone,
          delivery_photo_url: deliveryPhotoUrl || null,
          recipient_signature: recipientSignature || null,
          protection_days: protectionDays,
          protection_ends_at: protectionEnds,
          seller_tier: sellerTier,
          immediate_release_percent: immediatePct,
          immediate_release_amount: immediateReleaseAmount,
          held_remaining_amount: heldRemainingAmount,
        },
      },
      {
        actor_id: user.id,
        action: 'BUYER_PROTECTION_STARTED',
        target_type: 'order',
        target_id: orderId,
        result: 'active',
        metadata: {
          protection_days: protectionDays,
          protection_ends_at: protectionEnds,
        },
      },
      ...(immediateReleaseAmount > 0 && order.seller_id
        ? [
            {
              actor_id: order.seller_id,
              action:
                immediatePct >= 100
                  ? 'tier_immediate_payout_released'
                  : 'tier_partial_payout_released',
              target_type: 'order',
              target_id: orderId,
              result: immediatePct >= 100 ? 'paid' : 'partial_50_paid',
              metadata: {
                order_number: order.order_number,
                seller_tier: sellerTier,
                immediate_percent: immediatePct,
                immediate_amount: immediateReleaseAmount,
                held_remaining_amount: heldRemainingAmount,
                released_at: now.toISOString(),
              },
            },
          ]
        : []),
      ...(partnerEarning > 0
        ? [
            {
              actor_id: delivererId,
              action: 'delivery_partner_earning_payable',
              target_type: 'delivery_earning',
              target_id: orderId,
              result: 'payable',
              metadata: {
                order_id: orderId,
                order_number: order.order_number,
                delivery_ref: deliveryRef,
                courier_id: delivererId,
                courier_name: delivererName,
                delivery_fee_total: deliveryFee,
                split_percent: policy.deliveryPartnerSplitPercent,
                earning_amount: partnerEarning,
                decoupled_from_buyer_protection: true,
                earned_at: now.toISOString(),
              },
            },
          ]
        : []),
    ])

    revalidatePath('/delivery')
    revalidatePath('/admin/deliveries')
    revalidatePath('/admin/orders')
    revalidatePath(`/admin/orders/${orderId}`)
    revalidatePath('/admin/payouts')
    revalidatePath('/seller/orders')
    revalidatePath('/orders')
    revalidatePath(`/orders/${orderId}`)

    const orderRef = order.order_number || `SB-${orderId.slice(0, 8).toUpperCase()}`
    const protectionHours = protectionDays * 24

    await Promise.all([
      order.buyer_id
        ? sendOrderStatusNotificationEmail({
            recipientUserId: order.buyer_id,
            orderId,
            orderNumber: orderRef,
            event: 'delivery_verified_buyer',
            subject: `Delivery Verified for Order ${orderRef} — ${protectionHours}-Hour Protection Active`,
            headline: 'Delivery Handover Verified',
            summary: `Your delivery handover has been confirmed. Your ${protectionHours}-hour Buyer Protection inspection window is now active—verify all hardware specs and open a dispute before it closes if anything does not match.`,
            ctaPath: `/orders/${orderId}`,
            ctaLabel: 'View Order & Protection Window',
            details: [
              { label: 'Protection Window', value: `${protectionHours} hours` },
              {
                label: 'Window Closes',
                value: new Date(protectionEnds).toLocaleString('en-NG'),
              },
            ],
          })
        : Promise.resolve(),
      order.seller_id
        ? sendOrderStatusNotificationEmail({
            recipientUserId: order.seller_id,
            orderId,
            orderNumber: orderRef,
            event: 'delivery_verified_seller',
            subject:
              immediatePct >= 100
                ? `Handover Verified (${sellerTier}) — ₦${immediateReleaseAmount.toLocaleString()} Released`
                : immediatePct === 50
                ? `Handover Verified (${sellerTier}) — 50% Released, 50% in ${protectionHours}h Hold`
                : `Handover Verified (${sellerTier}) — ${protectionHours}h Buyer Protection Hold Started`,
            headline: 'Buyer Handover Confirmed',
            summary:
              immediatePct >= 100
                ? `The buyer verified delivery of order ${orderRef}. As a ${sellerRep?.tierDef.fullLabel || 'T3 – Trusted Seller'}, 100% (₦${immediateReleaseAmount.toLocaleString()}) has been credited to your Seller Wallet. Note: the buyer's ${protectionHours}-hour Buyer Protection period remains active.`
                : immediatePct === 50
                ? `The buyer verified delivery of order ${orderRef}. As a ${sellerRep?.tierDef.fullLabel || 'T2 – Established Seller'}, 50% (₦${immediateReleaseAmount.toLocaleString()}) is immediately available in your Seller Wallet and the remaining 50% (₦${heldRemainingAmount.toLocaleString()}) releases after the ${protectionHours}-hour Buyer Protection window.`
                : `The buyer verified delivery of order ${orderRef}. Under ${sellerRep?.tierDef.fullLabel || 'T1 – Developing Seller'} settlement, 100% of net proceeds remain in the ${protectionHours}-hour Buyer Protection Hold and release automatically once the window closes without a dispute.`,
            ctaPath: '/seller/payouts',
            ctaLabel: 'Track Payout Schedule',
            details: [
              { label: 'Seller Tier', value: sellerRep?.tierDef.fullLabel || 'T1 – Developing Seller' },
              { label: 'Released Now', value: `₦${immediateReleaseAmount.toLocaleString()} (${immediatePct}%)` },
              { label: 'In 72h Hold', value: `₦${heldRemainingAmount.toLocaleString()} (${100 - immediatePct}%)` },
            ],
          })
        : Promise.resolve(),
    ])

    return { success: true, partnerEarning }
  } catch (err: unknown) {
    return {
      error: err instanceof Error ? err.message : 'Could not verify delivery.',
    }
  }
}

/**
 * Spec §17 & §18: Record Delivery Exception with Evidence & Hold Seller Payout
 */
export async function reportDeliveryExceptionAction(
  arg1: unknown,
  arg2?: string,
  arg3?: string
): Promise<{ success?: boolean; error?: string }> {
  try {
    const { user, profile, adminDb, isDeliverer, isAdmin } =
      await getAuthedContext()

    let orderId = ''
    let reason = ''
    let notes = ''
    let evidencePhotoUrl = ''

    if (arg1 instanceof FormData) {
      orderId = String(
        arg1.get('orderId') || arg1.get('deliveryId') || arg1.get('id') || ''
      ).trim()
      reason = String(
        arg1.get('reason') || arg1.get('exceptionType') || ''
      ).trim()
      notes = String(arg1.get('notes') || arg1.get('description') || '').trim()
      evidencePhotoUrl = String(arg1.get('evidencePhotoUrl') || '').trim()
    } else if (typeof arg1 === 'string') {
      orderId = arg1.trim()
      reason = (arg2 || 'Delivery issue reported').trim()
      notes = (arg3 || '').trim()
    } else if (arg1 && typeof arg1 === 'object') {
      const obj = arg1 as Record<string, unknown>
      orderId = String(obj.orderId || obj.deliveryId || obj.id || '').trim()
      reason = String(obj.reason || obj.exceptionType || 'Delivery issue').trim()
      notes = String(obj.notes || obj.description || '').trim()
      evidencePhotoUrl = String(obj.evidencePhotoUrl || '').trim()
    }

    if (!orderId || !reason) {
      return { error: 'Order ID and exception reason are required.' }
    }

    const { data: order } = await adminDb
      .from('orders')
      .select('id, seller_id, courier_id, delivery_status')
      .eq('id', orderId)
      .maybeSingle()

    if (!order) return { error: 'Order not found.' }
    if (!isDeliverer && !isAdmin && order.seller_id !== user.id) {
      return { error: 'Forbidden: You are not authorized to log exceptions on this order.' }
    }

    const exceptionText = notes ? `${reason}: ${notes}` : reason
    const now = new Date().toISOString()

    // Spec §17: Hold seller payout when delivery exception occurs
    await adminDb
      .from('orders')
      .update({
        delivery_status: 'disputed',
        delivery_exception: exceptionText,
        payout_status: 'on_hold',
        updated_at: now,
      })
      .eq('id', orderId)


    await adminDb.from('audit_events').insert({
      actor_id: user.id,
      action: 'courier_reported_delivery_exception',
      target_type: 'order',
      target_id: orderId,
      result: 'exception',
      metadata: {
        reason,
        notes,
        evidence_photo_url: evidencePhotoUrl || null,
        reported_by: profile?.full_name || 'Delivery Partner',
        seller_payout_hold: true,
        reported_at: now,
      },
    })

    revalidatePath('/delivery')
    revalidatePath('/admin/deliveries')
    revalidatePath('/admin/orders')
    revalidatePath(`/admin/orders/${orderId}`)
    revalidatePath('/seller/orders')
    revalidatePath(`/orders/${orderId}`)

    return { success: true }
  } catch (err: unknown) {
    return {
      error: err instanceof Error ? err.message : 'Failed to report exception.',
    }
  }
}

/**
 * Admin Assign Courier Action (Strictly requires Admin role)
 */
export async function adminAssignCourierAction(formData: FormData): Promise<void> {
  const { user, adminDb, isAdmin } = await getAuthedContext()
  if (!isAdmin) throw new Error('Forbidden: Admin access required.')

  const orderId = String(formData.get('orderId') || '').trim()
  const courierId = String(formData.get('courierId') || '').trim()

  if (!orderId || !courierId) return

  const { data: courier } = await adminDb
    .from('profiles')
    .select('full_name, business_name, phone')
    .eq('id', courierId)
    .maybeSingle()

  const now = new Date().toISOString()
  await adminDb
    .from('orders')
    .update({
      courier_id: courierId,
      courier_name: courier?.full_name || courier?.business_name || 'Courier',
      courier_phone: courier?.phone || null,
      delivery_status: 'dispatched',
      updated_at: now,
    })
    .eq('id', orderId)

  await adminDb.from('audit_events').insert({
    actor_id: user.id,
    action: 'admin_assigned_courier',
    target_type: 'order',
    target_id: orderId,
    result: courierId,
    metadata: {
      courier_name: courier?.full_name || courier?.business_name || 'Courier',
    },
  })

  revalidatePath('/admin/deliveries')
  revalidatePath('/admin/orders')
  revalidatePath(`/admin/orders/${orderId}`)
  revalidatePath('/delivery')
}

/**
 * Admin Mark Delivery Partner Earning as Paid (Decoupled from Seller Payout)
 */
export async function adminMarkDeliveryEarningPaidAction(
  orderId: string
): Promise<{ success?: boolean; error?: string }> {
  try {
    const { user, adminDb, isAdmin } = await getAuthedContext()
    if (!isAdmin) return { error: 'Admin privileges required.' }

    await adminDb
      .from('audit_events')
      .update({ result: 'paid' })
      .eq('action', 'delivery_partner_earning_payable')
      .eq('target_id', orderId)

    await adminDb.from('audit_events').insert({
      actor_id: user.id,
      action: 'delivery_partner_earning_paid',
      target_type: 'delivery_earning',
      target_id: orderId,
      result: 'paid',
      metadata: { paid_at: new Date().toISOString() },
    })

    revalidatePath('/delivery')
    revalidatePath('/admin/payouts')
    revalidatePath(`/admin/orders/${orderId}`)
    return { success: true }
  } catch (err: unknown) {
    return {
      error: err instanceof Error ? err.message : 'Failed to mark earning paid.',
    }
  }
}

export const recordDeliveryException = reportDeliveryExceptionAction
export const reportDeliveryException = reportDeliveryExceptionAction
export const verifyDeliveryOTP = verifyDeliveryHandoverAction

/**
 * Item 3: Seller confirms stock availability & starts 24h dispatch SLA
 */
export async function sellerConfirmOrderAvailabilityAction(
  orderId: string
): Promise<{ success?: boolean; error?: string }> {
  try {
    const { user, adminDb, isAdmin } = await getAuthedContext()
    const { data: order } = await adminDb
      .from('orders')
      .select('id, seller_id, buyer_id, order_number, order_status, delivery_status')
      .eq('id', orderId)
      .maybeSingle()

    if (!order) return { error: 'Order not found.' }
    if (order.seller_id !== user.id && !isAdmin) {
      return { error: 'Forbidden: Only the order seller can confirm availability.' }
    }
    if (order.order_status === 'cancelled' || order.order_status === 'refunded') {
      return { error: 'This order is already cancelled or refunded.' }
    }
    if (order.delivery_status !== 'not_delivered') {
      return { success: true }
    }

    const now = new Date()
    const dispatchDeadline = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString()

    await adminDb
      .from('orders')
      .update({
        order_status: 'confirmed',
        updated_at: now.toISOString(),
      })
      .eq('id', orderId)

    await adminDb.from('audit_events').insert({
      actor_id: user.id,
      action: 'SELLER_CONFIRMED_ORDER',
      target_type: 'order',
      target_id: orderId,
      result: 'confirmed',
      metadata: {
        order_number: order.order_number,
        confirmed_at: now.toISOString(),
        dispatch_deadline_at: dispatchDeadline,
      },
    })

    if (order.buyer_id) {
      const orderRef = order.order_number || `SB-${orderId.slice(0, 8).toUpperCase()}`
      await sendOrderStatusNotificationEmail({
        recipientUserId: order.buyer_id,
        orderId,
        orderNumber: orderRef,
        event: 'seller_confirmed',
        subject: `Order ${orderRef} Confirmed — Preparing for Abuja Dispatch`,
        headline: 'Seller Confirmed Your Order',
        summary:
          'The seller has verified stock availability and is now preparing your item for dispatch within the 24-hour SLA.',
        ctaPath: `/orders/${orderId}`,
        ctaLabel: 'Track Order Status',
        details: [
          {
            label: 'Target Dispatch Window',
            value: `Before ${new Date(dispatchDeadline).toLocaleString('en-NG')}`,
          },
        ],
      })
    }

    revalidatePath('/seller/orders')
    revalidatePath(`/orders/${orderId}`)
    revalidatePath('/orders')
    revalidatePath(`/admin/orders/${orderId}`)
    return { success: true }
  } catch (err: unknown) {
    return {
      error: err instanceof Error ? err.message : 'Could not confirm order availability.',
    }
  }
}

/**
 * Item 3 / Test Scenario #5: Seller reports unable to fulfil (before or after confirming, prior to dispatch).
 * Cancels order, records approved refund for buyer, optionally marks listing out of stock, and escalates to Ops.
 */
export async function sellerReportUnableToFulfilAction(input: {
  orderId: string
  reason: string
  markOutOfStock?: boolean
}): Promise<{ success?: boolean; error?: string }> {
  try {
    const { user, adminDb, isAdmin } = await getAuthedContext()
    const orderId = String(input.orderId || '').trim()
    const reason = String(input.reason || 'Seller unable to fulfil order').trim().slice(0, 300)

    const { data: order } = await adminDb
      .from('orders')
      .select(
        'id, seller_id, buyer_id, product_id, order_number, amount, total_amount, order_status, delivery_status, payout_status'
      )
      .eq('id', orderId)
      .maybeSingle()

    if (!order) return { error: 'Order not found.' }
    if (order.seller_id !== user.id && !isAdmin) {
      return { error: 'Forbidden: Only the order seller can report non-fulfilment.' }
    }
    if (order.order_status === 'cancelled' || order.order_status === 'refunded') {
      return { success: true }
    }
    if (order.delivery_status !== 'not_delivered') {
      return {
        error:
          'This order has already been dispatched. Please contact Support or log a delivery exception.',
      }
    }

    const now = new Date().toISOString()
    const refundAmount = Number(order.total_amount || order.amount || 0)

    await adminDb
      .from('orders')
      .update({
        order_status: 'cancelled',
        status: 'cancelled',
        delivery_status: 'not_delivered',
        payout_status: 'cancelled',
        delivery_exception: `Seller unable to fulfil: ${reason}`,
        updated_at: now,
      })
      .eq('id', orderId)

    try {
      await adminDb.from('refunds').insert({
        refund_number: `RF-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`,
        order_id: orderId,
        buyer_id: order.buyer_id,
        seller_id: order.seller_id,
        amount: refundAmount,
        status: 'approved',
        reason: `Seller unable to fulfil: ${reason}`,
        approved_at: now,
        created_at: now,
        updated_at: now,
      })
    } catch {}

    // Prevent another buyer from ordering an unavailable item when seller marks out of stock
    if (input.markOutOfStock && order.product_id) {
      const { data: prod } = await adminDb
        .from('products')
        .select('id, specs')
        .eq('id', order.product_id)
        .maybeSingle()

      if (prod) {
        const specs = (prod.specs || {}) as Record<string, unknown>
        await adminDb
          .from('products')
          .update({
            status: 'paused',
            specs: {
              ...specs,
              stock_quantity: 0,
              last_stock_change_at: now,
              last_stock_change_source: `seller_unable_to_fulfil:${order.order_number || orderId}`,
            },
            updated_at: now,
          })
          .eq('id', order.product_id)
      }
    }

    await adminDb.from('audit_events').insert({
      actor_id: user.id,
      action: 'SELLER_UNABLE_TO_FULFIL',
      target_type: 'order',
      target_id: orderId,
      result: 'cancelled',
      metadata: {
        order_number: order.order_number,
        reason,
        refund_amount: refundAmount,
        marked_out_of_stock: Boolean(input.markOutOfStock),
        reported_at: now,
      },
    })

    try {
      await adminDb.from('support_tickets').insert({
        ticket_number: `NF-${Date.now().toString(36).toUpperCase().slice(-6)}`,
        user_id: order.buyer_id,
        order_id: orderId,
        category: 'orders_payments',
        queue: 'payments_disputes',
        priority: 'P2',
        status: 'open',
        subject: `Seller Unable to Fulfil Order ${order.order_number || orderId.slice(0, 8)} — Refund Approved`,
        summary: `Seller reported non-fulfilment before dispatch. Reason: ${reason}. Approved refund amount: ₦${refundAmount.toLocaleString()}.`,
        next_action: 'Process Paystack refund to buyer and confirm completion.',
        escalated_to_human: true,
        created_at: now,
        updated_at: now,
      })
    } catch {}

    if (order.buyer_id) {
      const orderRef = order.order_number || `SB-${orderId.slice(0, 8).toUpperCase()}`
      await sendOrderStatusNotificationEmail({
        recipientUserId: order.buyer_id,
        orderId,
        orderNumber: orderRef,
        event: 'unable_to_fulfil',
        subject: `Order ${orderRef} Cancelled — Full Refund Approved`,
        headline: 'Order Cancelled & Refund Approved',
        summary:
          'The seller reported they are unable to fulfil this order prior to dispatch. Your order has been cancelled and a full refund has been approved for processing by BenchTech Operations.',
        ctaPath: `/orders/${orderId}`,
        ctaLabel: 'View Refund & Order Status',
        details: [
          { label: 'Refund Amount', value: `₦${refundAmount.toLocaleString()}` },
          { label: 'Seller Reason', value: reason },
        ],
      })
    }

    revalidatePath('/seller/orders')
    revalidatePath('/seller/inventory')
    revalidatePath('/orders')
    revalidatePath(`/orders/${orderId}`)
    revalidatePath('/admin/orders')
    revalidatePath(`/admin/orders/${orderId}`)
    revalidatePath('/admin/support-desk')
    return { success: true }
  } catch (err: unknown) {
    return {
      error: err instanceof Error ? err.message : 'Could not record non-fulfilment.',
    }
  }
}
