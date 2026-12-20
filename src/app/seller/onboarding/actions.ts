'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getAdminDb } from '@/lib/supabase/admin'
import { verifyBankAccountWithProvider, NIGERIAN_BANKS } from '@/lib/verification/provider'
import { evaluateSellerAutoVerification } from '@/lib/verification/autoVerify'
import { notifyAdminsOfManualVerificationReview } from '@/lib/notifications/adminEmail'
import { invalidateSellerReputationCache } from '@/lib/reputation/engine'
import { invalidateAdminSidebarCountsCache } from '@/lib/admin/sidebarCounts'

function getAdminClient() {
  return getAdminDb()
}

export async function verifySellerBankAction(input: {
  accountNumber: string
  bankCode: string
  expectedName: string
}) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { ok: false, error: 'Authentication required.' }
  }

  const bank = NIGERIAN_BANKS.find((b) => b.code === input.bankCode)
  const bankName = bank?.name || 'Selected Bank'

  const result = await verifyBankAccountWithProvider({
    accountNumber: input.accountNumber,
    bankCode: input.bankCode,
    bankName,
    expectedHolderName: input.expectedName,
  })

  if (result.status !== 'verified') {
    return {
      ok: false,
      error: result.message,
      resolvedName: result.resolvedAccountName,
    }
  }

  return {
    ok: true,
    accountName: result.resolvedAccountName || input.expectedName,
    accountNumber: result.accountNumber,
    bankName: result.bankName,
    bankCode: input.bankCode,
  }
}

export async function saveOnboardingDraftAction(payload: Record<string, any>) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) return { ok: false, error: 'Unauthorized' }

  const admin = getAdminClient()
  await admin
    .from('profiles')
    .update({
      onboarding_data: payload,
      updated_at: new Date().toISOString(),
    })
    .eq('id', user.id)

  return { ok: true }
}

export async function submitSellerOnboardingAction(payload: {
  sellerType: 'individual' | 'business'
  // Personal / Representative
  fullName: string
  dob: string
  phone: string
  email: string
  repRole?: string
  // Identity
  idType: string
  idNumber: string
  idFrontUrl: string
  idBackUrl: string
  selfieUrl: string
  // Business
  businessName?: string
  cacNumber?: string
  tinNumber?: string
  businessPhone?: string
  businessEmail?: string
  cacCertUrl?: string
  tinCertUrl?: string
  otherDocUrl?: string
  // Address
  streetAddress: string
  city: string
  state: string
  postalCode: string
  addressProofType: string
  addressProofUrl: string
  // Bank
  bankName: string
  bankCode: string
  accountNumber: string
  accountHolderName: string
  bankVerified: boolean
}) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { ok: false, error: 'You must be signed in to submit verification.' }
  }

  // Server-side validation
  if (!payload.fullName || !payload.phone || !payload.idNumber || !payload.streetAddress) {
    return { ok: false, error: 'Please complete all required personal, identity, and address fields.' }
  }

  if (!payload.bankVerified || !payload.accountNumber || !payload.bankName) {
    return { ok: false, error: 'Please verify your payout bank account before submitting.' }
  }

  if (payload.sellerType === 'business' && (!payload.businessName || !payload.cacNumber)) {
    return { ok: false, error: 'Business name and CAC registration number are required.' }
  }

  const maskedId =
    payload.idNumber.length > 4
      ? `${'*'.repeat(payload.idNumber.length - 4)}${payload.idNumber.slice(-4)}`
      : payload.idNumber

  const admin = getAdminClient()
  const displayStoreName =
    payload.sellerType === 'business' ? payload.businessName! : payload.fullName


    const autoCheck = await evaluateSellerAutoVerification({
    supabaseAdmin: admin,
    sellerId: user.id,
    sellerType: payload.sellerType,
    fullName: payload.fullName,
    businessName: payload.businessName,
    idNumber: payload.idNumber,
    cacNumber: payload.cacNumber,
    phone: payload.phone,
    accountNumber: payload.accountNumber,
    accountHolderName: payload.accountHolderName,
    idFrontUrl: payload.idFrontUrl,
    selfieUrl: payload.selfieUrl,
    cacCertUrl: payload.cacCertUrl,
  })

  const now = new Date().toISOString()
  const finalStatus = autoCheck.approved ? 'verified' : 'under_review'
  const finalTechTrust = autoCheck.approved ? 'verified' : 'pending'
  const resolvedEmail =
    (user.email || payload.email || payload.businessEmail || '').trim().toLowerCase() || null

  const { data: existingProfile } = await admin
    .from('profiles')
    .select('role, roles, is_admin')
    .eq('id', user.id)
    .maybeSingle()

  const existingRoles: string[] = Array.isArray(existingProfile?.roles)
    ? existingProfile.roles.map(String)
    : existingProfile?.role
    ? [String(existingProfile.role)]
    : ['buyer']
  const nextRoles = Array.from(new Set([...existingRoles, 'buyer', 'seller']))
  const keepAdminRole =
    existingProfile?.is_admin === true ||
    existingProfile?.role === 'admin' ||
    existingRoles.includes('admin')

  // 1. Upsert into seller_verifications using ACTUAL auto-verification result
  await admin.from('seller_verifications').upsert(
    {
      seller_id: user.id,
      seller_type: payload.sellerType,
      status: finalStatus,
      legal_name: payload.fullName,
      date_of_birth: payload.dob,
      phone: payload.phone,
      email: resolvedEmail || payload.email,
      representative_role: payload.repRole || null,
      id_type: payload.idType,
      id_number_masked: maskedId,
      id_front_url: payload.idFrontUrl,
      id_back_url: payload.idBackUrl,
      selfie_url: payload.selfieUrl,
      business_name: payload.businessName || null,
      cac_number: payload.cacNumber || null,
      tin_number: payload.tinNumber || null,
      business_phone: payload.businessPhone || null,
      business_email: payload.businessEmail || resolvedEmail || null,
      cac_cert_url: payload.cacCertUrl || null,
      tin_cert_url: payload.tinCertUrl || null,
      other_doc_url: payload.otherDocUrl || null,
      street_address: payload.streetAddress,
      city: payload.city,
      state: payload.state,
      postal_code: payload.postalCode,
      address_proof_type: payload.addressProofType,
      address_proof_url: payload.addressProofUrl,
      bank_name: payload.bankName,
      bank_code: payload.bankCode,
      account_number: payload.accountNumber,
      account_holder_name: payload.accountHolderName,
      bank_name_matched: autoCheck.checks.bankNameMatched,
      action_required_note: autoCheck.approved ? null : autoCheck.reason,
      reviewed_at: autoCheck.approved ? now : null,
      submitted_at: now,
      updated_at: now,
    },
    { onConflict: 'seller_id' }
  )

  // 2. Sync to profiles table (including email so Admin Users always displays it!)
  await admin
    .from('profiles')
    .update({
      full_name: payload.fullName,
      business_name: displayStoreName,
      ...(resolvedEmail ? { email: resolvedEmail } : {}),
      phone: payload.phone,
      district: payload.city || 'Abuja',
      role: keepAdminRole ? 'admin' : 'seller',
      roles: nextRoles,
      is_seller: true,
      seller_type: payload.sellerType,
      verification_state: finalStatus,
      tech_trust_status: finalTechTrust,
      verification_feedback: autoCheck.approved ? null : autoCheck.reason,
      ...(autoCheck.approved ? { verified_at: now } : {}),
      cac_number: payload.cacNumber || null,
      tin_number: payload.tinNumber || null,
      street_address: payload.streetAddress,
      city: payload.city,
      state: payload.state,
      postal_code: payload.postalCode,
      bank_name: payload.bankName,
      bank_code: payload.bankCode,
      account_number: payload.accountNumber,
      account_name: payload.accountHolderName,
      bank_verified: true,
      onboarding_data: payload,
      updated_at: now,
    })
    .eq('id', user.id)

  // Ensure new seller has an ad_wallets row initialized
  try {
    const { data: existingWallet } = await admin
      .from('ad_wallets')
      .select('seller_id')
      .eq('seller_id', user.id)
      .maybeSingle()
    if (!existingWallet) {
      await admin.from('ad_wallets').insert({
        seller_id: user.id,
        balance: 0,
        total_spent: 0,
        created_at: now,
        updated_at: now,
      })
    }
  } catch {}

  // 3. Record append-only audit event
  await admin.from('audit_events').insert({
    actor_id: user.id,
    action: autoCheck.approved
      ? 'seller_auto_verified'
      : 'seller_verification_escalated_manual',
    target_type: 'seller_verification',
    target_id: user.id,
    result: finalStatus,
    metadata: {
      seller_type: payload.sellerType,
      id_type: payload.idType,
      bank_verified: true,
      auto_approved: autoCheck.approved,
      reason: autoCheck.reason,
      flags: autoCheck.flags,
      checks: autoCheck.checks,
    },
  })

  // 4. Extreme cases ONLY: escalate to manual Admin review & email all Admins
  if (!autoCheck.approved) {
    await notifyAdminsOfManualVerificationReview({
      sellerId: user.id,
      sellerType: payload.sellerType,
      displayName: displayStoreName,
      legalName: payload.fullName,
      email: resolvedEmail || payload.email || '',
      phone: payload.phone,
      bankName: payload.bankName,
      accountNumber: payload.accountNumber,
      accountHolderName: payload.accountHolderName,
      flags: autoCheck.flags,
      reason: autoCheck.reason,
    })
  }

  invalidateSellerReputationCache(user.id)
  invalidateAdminSidebarCountsCache()

  revalidatePath('/seller/onboarding')
  revalidatePath('/seller/dashboard')
  revalidatePath('/seller')
  revalidatePath('/sellers')
  revalidatePath('/admin/verifications')
  revalidatePath('/admin/users')
  revalidatePath('/admin/support-desk')

  return {
    ok: true,
    status: finalStatus,
    autoVerified: autoCheck.approved,
    reason: autoCheck.reason,
  }
}

/**
 * Incremental completion action for verified or partially-verified sellers who only
 * need to provide a few missing items (e.g., ID upload, address, or payout bank)
 * without repeating the full onboarding wizard.
 */
export async function completeMissingVerificationItemsAction(payload: {
  sellerType: 'individual' | 'business'
  fullName?: string
  dob?: string
  phone?: string
  email?: string
  repRole?: string
  idType?: string
  idNumber?: string
  idFrontUrl?: string
  idBackUrl?: string
  selfieUrl?: string
  businessName?: string
  cacNumber?: string
  tinNumber?: string
  businessPhone?: string
  businessEmail?: string
  cacCertUrl?: string
  tinCertUrl?: string
  streetAddress?: string
  city?: string
  state?: string
  postalCode?: string
  addressProofType?: string
  addressProofUrl?: string
  bankName?: string
  bankCode?: string
  accountNumber?: string
  accountHolderName?: string
  bankVerified?: boolean
}) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { ok: false, error: 'Authentication required.' }
  }

  const admin = getAdminClient()
  const now = new Date().toISOString()

  const [{ data: existingProfile }, { data: existingVerification }] =
    await Promise.all([
      admin.from('profiles').select('*').eq('id', user.id).maybeSingle(),
      admin
        .from('seller_verifications')
        .select('*')
        .eq('seller_id', user.id)
        .maybeSingle(),
    ])

  const wasAlreadyVerified =
    existingVerification?.status === 'verified' ||
    existingProfile?.verification_state === 'verified' ||
    existingProfile?.tech_trust_status === 'verified'

  const mergedFullName = (
    payload.fullName ||
    existingVerification?.legal_name ||
    existingProfile?.full_name ||
    ''
  ).trim()
  const mergedPhone = (
    payload.phone ||
    existingVerification?.phone ||
    existingProfile?.phone ||
    ''
  ).trim()
  const mergedEmail = (
    user.email ||
    payload.email ||
    existingVerification?.email ||
    existingProfile?.email ||
    ''
  )
    .trim()
    .toLowerCase()
  const mergedDob =
    payload.dob || existingVerification?.date_of_birth || null
  const mergedIdType =
    payload.idType ||
    existingVerification?.id_type ||
    'NIN (National Identification Number)'
  const rawIdNum = (payload.idNumber || '').trim()
  const maskedId = rawIdNum
    ? rawIdNum.length > 4
      ? `${'*'.repeat(rawIdNum.length - 4)}${rawIdNum.slice(-4)}`
      : rawIdNum
    : existingVerification?.id_number_masked || null
  const mergedIdFront =
    payload.idFrontUrl || existingVerification?.id_front_url || null
  const mergedIdBack =
    payload.idBackUrl || existingVerification?.id_back_url || null
  const mergedSelfie =
    payload.selfieUrl || existingVerification?.selfie_url || null

  const mergedBusinessName = (
    payload.businessName ||
    existingVerification?.business_name ||
    existingProfile?.business_name ||
    ''
  ).trim()
  const mergedCac = (
    payload.cacNumber ||
    existingVerification?.cac_number ||
    existingProfile?.cac_number ||
    ''
  ).trim()
  const mergedTin = (
    payload.tinNumber ||
    existingVerification?.tin_number ||
    existingProfile?.tin_number ||
    ''
  ).trim()
  const mergedCacCert =
    payload.cacCertUrl || existingVerification?.cac_cert_url || null
  const mergedTinCert =
    payload.tinCertUrl || existingVerification?.tin_cert_url || null

  const mergedStreet = (
    payload.streetAddress ||
    existingVerification?.street_address ||
    existingProfile?.street_address ||
    ''
  ).trim()
  const mergedCity = (
    payload.city ||
    existingVerification?.city ||
    existingProfile?.city ||
    existingProfile?.district ||
    'Abuja'
  ).trim()
  const mergedState = (
    payload.state ||
    existingVerification?.state ||
    existingProfile?.state ||
    'FCT - Abuja'
  ).trim()
  const mergedPostal = (
    payload.postalCode ||
    existingVerification?.postal_code ||
    existingProfile?.postal_code ||
    ''
  ).trim()
  const mergedAddressProofType =
    payload.addressProofType ||
    existingVerification?.address_proof_type ||
    'Utility Bill'
  const mergedAddressProofUrl =
    payload.addressProofUrl || existingVerification?.address_proof_url || null

  const mergedBankName = (
    payload.bankName ||
    existingVerification?.bank_name ||
    existingProfile?.bank_name ||
    ''
  ).trim()
  const mergedBankCode = (
    payload.bankCode ||
    existingVerification?.bank_code ||
    existingProfile?.bank_code ||
    ''
  ).trim()
  const mergedAccountNumber = (
    payload.accountNumber ||
    existingVerification?.account_number ||
    existingProfile?.account_number ||
    ''
  ).trim()
  const mergedAccountHolder = (
    payload.accountHolderName ||
    existingVerification?.account_holder_name ||
    existingProfile?.account_name ||
    ''
  ).trim()
  const mergedBankVerified = Boolean(
    payload.bankVerified ||
      existingVerification?.bank_name_matched ||
      existingProfile?.bank_verified ||
      (mergedBankName && mergedAccountNumber.replace(/\D/g, '').length === 10)
  )

  const sellerType = payload.sellerType
  const isNowFullyComplete =
    Boolean(mergedFullName && mergedPhone) &&
    Boolean((rawIdNum || maskedId) && mergedIdFront && mergedSelfie) &&
    Boolean(mergedStreet && mergedCity) &&
    Boolean(mergedBankName && mergedAccountNumber.replace(/\D/g, '').length === 10) &&
    (sellerType === 'individual' ||
      Boolean(mergedBusinessName && mergedCac && mergedCacCert))

  let finalStatus = wasAlreadyVerified ? 'verified' : 'draft'
  let finalTechTrust = wasAlreadyVerified ? 'verified' : 'unverified'
  let autoReason: string | null = null

  if (!wasAlreadyVerified && isNowFullyComplete) {
    const autoCheck = await evaluateSellerAutoVerification({
      supabaseAdmin: admin,
      sellerId: user.id,
      sellerType,
      fullName: mergedFullName,
      businessName: mergedBusinessName || undefined,
      idNumber: rawIdNum || maskedId || 'VERIFIED-ID',
      cacNumber: mergedCac || undefined,
      phone: mergedPhone,
      accountNumber: mergedAccountNumber,
      accountHolderName: mergedAccountHolder || mergedFullName,
      idFrontUrl: mergedIdFront || '',
      selfieUrl: mergedSelfie || '',
      cacCertUrl: mergedCacCert || undefined,
    })

    finalStatus = autoCheck.approved ? 'verified' : 'under_review'
    finalTechTrust = autoCheck.approved ? 'verified' : 'pending'
    autoReason = autoCheck.approved ? null : autoCheck.reason

    if (!autoCheck.approved) {
      await notifyAdminsOfManualVerificationReview({
        sellerId: user.id,
        sellerType,
        displayName:
          sellerType === 'business'
            ? mergedBusinessName || mergedFullName
            : mergedFullName,
        legalName: mergedFullName,
        email: mergedEmail,
        phone: mergedPhone,
        bankName: mergedBankName,
        accountNumber: mergedAccountNumber,
        accountHolderName: mergedAccountHolder || mergedFullName,
        flags: autoCheck.flags,
        reason: autoCheck.reason,
      })
    }
  } else if (wasAlreadyVerified) {
    finalStatus = 'verified'
    finalTechTrust = 'verified'
  }

  const existingRoles: string[] = Array.isArray(existingProfile?.roles)
    ? existingProfile.roles.map(String)
    : existingProfile?.role
    ? [String(existingProfile.role)]
    : ['buyer']
  const nextRoles = Array.from(new Set([...existingRoles, 'buyer', 'seller']))
  const keepAdminRole =
    existingProfile?.is_admin === true ||
    existingProfile?.role === 'admin' ||
    existingRoles.includes('admin')

  await admin.from('seller_verifications').upsert(
    {
      seller_id: user.id,
      seller_type: sellerType,
      status: finalStatus,
      legal_name: mergedFullName || null,
      date_of_birth: mergedDob,
      phone: mergedPhone || null,
      email: mergedEmail || null,
      representative_role:
        payload.repRole || existingVerification?.representative_role || null,
      id_type: mergedIdType,
      id_number_masked: maskedId,
      id_front_url: mergedIdFront,
      id_back_url: mergedIdBack,
      selfie_url: mergedSelfie,
      business_name: mergedBusinessName || null,
      cac_number: mergedCac || null,
      tin_number: mergedTin || null,
      business_phone:
        payload.businessPhone ||
        existingVerification?.business_phone ||
        mergedPhone ||
        null,
      business_email:
        payload.businessEmail ||
        existingVerification?.business_email ||
        mergedEmail ||
        null,
      cac_cert_url: mergedCacCert,
      tin_cert_url: mergedTinCert,
      street_address: mergedStreet || null,
      city: mergedCity || null,
      state: mergedState || null,
      postal_code: mergedPostal || null,
      address_proof_type: mergedAddressProofType,
      address_proof_url: mergedAddressProofUrl,
      bank_name: mergedBankName || null,
      bank_code: mergedBankCode || null,
      account_number: mergedAccountNumber || null,
      account_holder_name: mergedAccountHolder || null,
      bank_name_matched: mergedBankVerified,
      action_required_note: autoReason,
      ...(finalStatus === 'verified' && !existingVerification?.reviewed_at
        ? { reviewed_at: now }
        : {}),
      submitted_at: existingVerification?.submitted_at || now,
      updated_at: now,
    },
    { onConflict: 'seller_id' }
  )

  const mergedOnboardingData = {
    ...((existingProfile?.onboarding_data || {}) as Record<string, unknown>),
    ...payload,
    sellerType,
  }

  await admin
    .from('profiles')
    .update({
      ...(mergedFullName ? { full_name: mergedFullName } : {}),
      ...(mergedBusinessName ? { business_name: mergedBusinessName } : {}),
      ...(mergedEmail ? { email: mergedEmail } : {}),
      ...(mergedPhone ? { phone: mergedPhone } : {}),
      district: mergedCity || 'Abuja',
      role: keepAdminRole ? 'admin' : 'seller',
      roles: nextRoles,
      is_seller: true,
      seller_type: sellerType,
      verification_state: finalStatus,
      tech_trust_status: finalTechTrust,
      ...(finalStatus === 'verified' ? { verification_feedback: null } : {}),
      ...(finalStatus === 'verified' && !existingProfile?.verified_at
        ? { verified_at: now }
        : {}),
      ...(mergedCac ? { cac_number: mergedCac } : {}),
      ...(mergedTin ? { tin_number: mergedTin } : {}),
      ...(mergedStreet ? { street_address: mergedStreet } : {}),
      ...(mergedCity ? { city: mergedCity } : {}),
      ...(mergedState ? { state: mergedState } : {}),
      ...(mergedPostal ? { postal_code: mergedPostal } : {}),
      ...(mergedBankName ? { bank_name: mergedBankName } : {}),
      ...(mergedBankCode ? { bank_code: mergedBankCode } : {}),
      ...(mergedAccountNumber ? { account_number: mergedAccountNumber } : {}),
      ...(mergedAccountHolder ? { account_name: mergedAccountHolder } : {}),
      ...(mergedBankVerified ? { bank_verified: true } : {}),
      onboarding_data: mergedOnboardingData,
      updated_at: now,
    })
    .eq('id', user.id)

  await admin.from('audit_events').insert({
    actor_id: user.id,
    action: 'seller_verification_items_completed',
    target_type: 'seller_verification',
    target_id: user.id,
    result: finalStatus,
    metadata: {
      seller_type: sellerType,
      was_already_verified: wasAlreadyVerified,
      is_now_fully_complete: isNowFullyComplete,
    },
  })

  invalidateSellerReputationCache(user.id)
  invalidateAdminSidebarCountsCache()

  revalidatePath('/seller/onboarding')
  revalidatePath('/seller/dashboard')
  revalidatePath('/seller/store')
  revalidatePath('/sellers')
  revalidatePath('/admin/verifications')
  revalidatePath('/admin/users')

  return {
    ok: true,
    status: finalStatus,
    isFullyComplete: isNowFullyComplete,
  }
}

/**
 * Dedicated account upgrade allowing an Individual Seller (verified or active)
 * to switch cleanly to an Organization / Registered Business Seller by submitting
 * only their organization / CAC details while keeping existing identity & verification intact.
 */
export async function upgradeToOrganizationAction(payload: {
  businessName: string
  cacNumber: string
  tinNumber?: string
  repRole?: string
  businessPhone?: string
  businessEmail?: string
  cacCertUrl: string
  tinCertUrl?: string
  bankName?: string
  bankCode?: string
  accountNumber?: string
  accountHolderName?: string
  bankVerified?: boolean
}) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { ok: false, error: 'Authentication required.' }
  }

  const businessName = (payload.businessName || '').trim()
  const cacNumber = (payload.cacNumber || '').trim()
  const cacCertUrl = (payload.cacCertUrl || '').trim()

  if (!businessName || businessName.length < 2) {
    return { ok: false, error: 'Please enter your registered organization name.' }
  }
  if (!cacNumber || cacNumber.length < 4) {
    return {
      ok: false,
      error: 'Please enter your CAC registration number (e.g. RC 1234567 or BN 1234567).',
    }
  }
  if (!cacCertUrl) {
    return {
      ok: false,
      error: 'Please upload your CAC Registration Certificate.',
    }
  }

  const admin = getAdminClient()
  const now = new Date().toISOString()

  const [{ data: existingProfile }, { data: existingVerification }] =
    await Promise.all([
      admin.from('profiles').select('*').eq('id', user.id).maybeSingle(),
      admin
        .from('seller_verifications')
        .select('*')
        .eq('seller_id', user.id)
        .maybeSingle(),
    ])

  const wasAlreadyVerified =
    existingVerification?.status === 'verified' ||
    existingProfile?.verification_state === 'verified' ||
    existingProfile?.tech_trust_status === 'verified'

  const resolvedEmail = (
    payload.businessEmail ||
    user.email ||
    existingProfile?.email ||
    ''
  )
    .trim()
    .toLowerCase()
  const resolvedPhone = (
    payload.businessPhone ||
    existingProfile?.phone ||
    existingVerification?.phone ||
    ''
  ).trim()

  const nextStatus = wasAlreadyVerified
    ? 'verified'
    : existingVerification?.status || existingProfile?.verification_state || 'draft'

  await admin.from('seller_verifications').upsert(
    {
      seller_id: user.id,
      seller_type: 'business',
      status: nextStatus,
      legal_name:
        existingVerification?.legal_name || existingProfile?.full_name || businessName,
      phone: existingVerification?.phone || resolvedPhone || null,
      email: existingVerification?.email || resolvedEmail || null,
      representative_role: payload.repRole?.trim() || 'Director / Owner',
      business_name: businessName,
      cac_number: cacNumber,
      tin_number: payload.tinNumber?.trim() || existingVerification?.tin_number || null,
      business_phone: resolvedPhone || null,
      business_email: resolvedEmail || null,
      cac_cert_url: cacCertUrl,
      tin_cert_url: payload.tinCertUrl?.trim() || existingVerification?.tin_cert_url || null,
      ...(payload.bankVerified && payload.accountNumber && payload.bankName
        ? {
            bank_name: payload.bankName,
            bank_code: payload.bankCode || null,
            account_number: payload.accountNumber,
            account_holder_name: payload.accountHolderName || businessName,
            bank_name_matched: true,
          }
        : {}),
      submitted_at: existingVerification?.submitted_at || now,
      updated_at: now,
    },
    { onConflict: 'seller_id' }
  )

  await admin
    .from('profiles')
    .update({
      seller_type: 'business',
      business_name: businessName,
      cac_number: cacNumber,
      ...(payload.tinNumber?.trim() ? { tin_number: payload.tinNumber.trim() } : {}),
      ...(wasAlreadyVerified
        ? { verification_state: 'verified', tech_trust_status: 'verified' }
        : {}),
      ...(payload.bankVerified && payload.accountNumber && payload.bankName
        ? {
            bank_name: payload.bankName,
            bank_code: payload.bankCode || null,
            account_number: payload.accountNumber,
            account_name: payload.accountHolderName || businessName,
            bank_verified: true,
          }
        : {}),
      onboarding_data: {
        ...((existingProfile?.onboarding_data || {}) as Record<string, unknown>),
        sellerType: 'business',
        businessName,
        cacNumber,
        tinNumber: payload.tinNumber?.trim() || '',
        cacCertUrl,
      },
      updated_at: now,
    })
    .eq('id', user.id)

  await admin.from('audit_events').insert({
    actor_id: user.id,
    action: 'seller_upgraded_to_organization',
    target_type: 'seller_verification',
    target_id: user.id,
    result: nextStatus,
    metadata: {
      business_name: businessName,
      cac_number: cacNumber,
      was_already_verified: wasAlreadyVerified,
      corporate_bank_updated: Boolean(payload.bankVerified && payload.accountNumber),
    },
  })

  invalidateSellerReputationCache(user.id)
  invalidateAdminSidebarCountsCache()

  revalidatePath('/seller/onboarding')
  revalidatePath('/seller/dashboard')
  revalidatePath('/seller/store')
  revalidatePath(`/sellers/${user.id}`)
  revalidatePath('/sellers')
  revalidatePath('/admin/verifications')
  revalidatePath('/admin/users')

  return {
    ok: true,
    status: nextStatus,
    businessName,
    cacNumber,
  }
}