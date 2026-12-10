import { checkNameConsistency } from './provider'

export type AutoVerifyOutcome = {
  approved: boolean
  status: 'verified' | 'under_review' | 'action_required'
  reason: string
  flags: string[]
  checks: {
    bankNameMatched: boolean
    noDuplicateBank: boolean
    noDuplicatePhone: boolean
    documentsPresent: boolean
    aiDocumentMatch: boolean | null
  }
}

async function loadDocumentBytes(
  supabaseAdmin: any,
  docUrl: string
): Promise<{ base64: string; mimeType: string } | null> {
  if (!docUrl) return null

  try {
    // Handle our private KYC proxy route: /api/uploads/kyc?path=<encodedPath>
    if (docUrl.includes('/api/uploads/kyc')) {
      const parsed = new URL(docUrl, 'https://shopbenchtech.com')
      const storagePath = parsed.searchParams.get('path')
      if (storagePath) {
        const { data: blob, error } = await supabaseAdmin.storage
          .from('vendor-documents')
          .download(storagePath)
        if (!error && blob) {
          const ab = await blob.arrayBuffer()
          return {
            base64: Buffer.from(ab).toString('base64'),
            mimeType: blob.type || 'image/jpeg',
          }
        }
      }
      return null
    }

    // Handle absolute http(s) URLs
    if (/^https?:\/\//i.test(docUrl)) {
      const imgRes = await fetch(docUrl)
      if (!imgRes.ok) return null
      const ab = await imgRes.arrayBuffer()
      return {
        base64: Buffer.from(ab).toString('base64'),
        mimeType: imgRes.headers.get('content-type') || 'image/jpeg',
      }
    }
  } catch {
    return null
  }

  return null
}

/**
 * Evaluates a seller onboarding submission.
 * Policy: Seller verification is AUTOMATIC by default.
 * Only EXTREME cases are escalated to manual Admin review (+ Admin email alert):
 *   1. Duplicate bank account linked to another seller (fraud / multi-accounting)
 *   2. Duplicate phone number linked to another seller (multi-accounting)
 *   3. Payout bank account holder name does not match applicant / business name
 *   4. Missing mandatory identity/selfie (or CAC for business) documents
 *   5. AI document inspection explicitly flags a clearly fraudulent / unrelated ID image
 */
export async function evaluateSellerAutoVerification(params: {
  supabaseAdmin: any
  sellerId: string
  sellerType: 'individual' | 'business'
  fullName: string
  businessName?: string
  idNumber: string
  cacNumber?: string
  phone: string
  accountNumber: string
  accountHolderName: string
  idFrontUrl: string
  selfieUrl: string
  cacCertUrl?: string
}): Promise<AutoVerifyOutcome> {
  const {
    supabaseAdmin,
    sellerId,
    sellerType,
    fullName,
    businessName,
    phone,
    accountNumber,
    accountHolderName,
    idFrontUrl,
    selfieUrl,
    cacCertUrl,
  } = params

  const expectedName = sellerType === 'business' ? businessName || fullName : fullName

  // 1. Check Bank Name Match (accepts match against business name OR legal representative name)
  const bankNameMatched =
    checkNameConsistency(expectedName, accountHolderName) ||
    checkNameConsistency(fullName, accountHolderName)

  // 2. Check for Duplicate Bank Account across other sellers
  const { data: dupBank } = await supabaseAdmin
    .from('seller_verifications')
    .select('seller_id')
    .eq('account_number', accountNumber)
    .neq('seller_id', sellerId)
    .limit(1)

  const noDuplicateBank = !dupBank || dupBank.length === 0

  // 3. Check for Duplicate Phone across other sellers
  const { data: dupPhone } = await supabaseAdmin
    .from('seller_verifications')
    .select('seller_id')
    .eq('phone', phone)
    .neq('seller_id', sellerId)
    .limit(1)

  const noDuplicatePhone = !dupPhone || dupPhone.length === 0

  // 4. Verify required document URLs exist
  const documentsPresent =
    sellerType === 'business'
      ? Boolean(idFrontUrl && selfieUrl && cacCertUrl)
      : Boolean(idFrontUrl && selfieUrl)

  // 5. Optional: Extreme fraud/tamper screen via Gemini Vision (reads private vendor-documents directly)
  // Only flags extreme cases (clearly fake/non-ID image or completely different person's name).
  // Transient errors or blurry/inconclusive reads do NOT block automatic approval.
  let aiDocumentMatch: boolean | null = null
  let aiExtremeFlagReason: string | null = null
  const geminiKey = (process.env.GEMINI_API_KEY || '').trim()

  if (geminiKey && idFrontUrl && documentsPresent) {
    try {
      const docFile = await loadDocumentBytes(supabaseAdmin, idFrontUrl)
      if (docFile) {
        const prompt = `You are a fraud-screening check for Nigerian seller KYC.
Applicant legal name: "${fullName}".
Inspect this uploaded image. ONLY mark "extremeFraudFlag": true if this image is clearly NOT a government ID/NIN slip/passport/driver's license/voter card (e.g., blank photo, meme, random object, screenshot of text) OR if the readable name on the ID clearly belongs to a completely unrelated person. Minor spelling variations, abbreviations, middle-name ordering, or slight camera blur should NOT trigger extremeFraudFlag.
Reply strictly with JSON: {"extremeFraudFlag": boolean, "validId": boolean, "nameMatches": boolean, "reason": string}`

        const geminiRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${geminiKey}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [
                {
                  parts: [
                    { text: prompt },
                    {
                      inline_data: {
                        mime_type: docFile.mimeType,
                        data: docFile.base64,
                      },
                    },
                  ],
                },
              ],
              generationConfig: { responseMimeType: 'application/json' },
            }),
          }
        )

        if (geminiRes.ok) {
          const geminiData = await geminiRes.json()
          const rawText = geminiData?.candidates?.[0]?.content?.parts?.[0]?.text
          if (rawText) {
            const parsed = JSON.parse(rawText)
            if (parsed.extremeFraudFlag === true) {
              aiDocumentMatch = false
              aiExtremeFlagReason =
                typeof parsed.reason === 'string' && parsed.reason.trim()
                  ? `Flagged ID document: ${parsed.reason.trim()}`
                  : 'Flagged ID document: Uploaded file failed automated authenticity/name screening.'
            } else {
              aiDocumentMatch = true
            }
          }
        }
      }
    } catch {
      // Non-fatal: transient AI outage never blocks genuine sellers
      aiDocumentMatch = null
    }
  }

  // Collect extreme-case flags
  const flags: string[] = []
  if (!noDuplicateBank) {
    flags.push('Duplicate bank account number is already linked to another seller.')
  }
  if (!noDuplicatePhone) {
    flags.push('Duplicate phone number is already linked to another seller.')
  }
  if (!bankNameMatched) {
    flags.push(
      `Bank account holder name ("${accountHolderName}") does not match applicant name ("${expectedName}").`
    )
  }
  if (!documentsPresent) {
    flags.push('Required identity, selfie, or business registration documents are missing.')
  }
  if (aiDocumentMatch === false && aiExtremeFlagReason) {
    flags.push(aiExtremeFlagReason)
  }

  // Automatic approval unless an extreme risk flag was raised (or explicitly disabled by env)
  const autoDisabled = process.env.DISABLE_AUTO_SELLER_VERIFICATION === 'true'
  if (flags.length === 0 && !autoDisabled) {
    return {
      approved: true,
      status: 'verified',
      reason: 'Automatically verified — bank match, uniqueness, and required KYC documents passed.',
      flags: [],
      checks: {
        bankNameMatched,
        noDuplicateBank,
        noDuplicatePhone,
        documentsPresent,
        aiDocumentMatch,
      },
    }
  }

  return {
    approved: false,
    status: 'under_review',
    reason: flags.length > 0 ? flags.join(' ') : 'Held for manual admin verification.',
    flags,
    checks: {
      bankNameMatched,
      noDuplicateBank,
      noDuplicatePhone,
      documentsPresent,
      aiDocumentMatch,
    },
  }
}
