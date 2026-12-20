export type SupportCategory =
  | 'orders_payments'
  | 'delivery_pickup'
  | 'returns_refunds'
  | 'seller_verification'
  | 'seller_reputation_tiers'
  | 'storefront_listings'
  | 'account_security'
  | 'policies_fees'

export type SupportPriority = 'P1' | 'P2' | 'P3' | 'P4'

export interface KnowledgeArticle {
  id: string
  title: string
  category: SupportCategory
  audience?: 'buyer' | 'seller' | 'both'
  owner: string
  version: string
  lastReviewed: string
  summary: string
  content: string[]
  keywords: string[]
}

export const SUPPORT_OPERATING_HOURS = {
  aiAvailability: '24/7 Automated Assistance (Instant)',
  humanSupportHours: 'Monday – Saturday, 8:00 AM – 6:00 PM WAT (Abuja)',
  supportEmail: 'admin@shopbenchtech.com',
}

export const OPERATIONAL_QUEUES = [
  {
    id: 'customer_order_support',
    label: 'Customer & Order Support',
    description:
      'Account questions, general enquiries, order guidance, and eligible cancellations.',
  },
  {
    id: 'delivery_operations',
    label: 'Delivery & Courier Operations',
    description:
      'Failed collection, dispatch delays, missing parcels, and handover OTP exceptions.',
  },
  {
    id: 'payments_disputes',
    label: 'Payments & Financial Disputes',
    description:
      'Payment verification, 72h protection holds, refund investigations, and T1/T2/T3 settlements.',
  },
  {
    id: 'seller_support',
    label: 'Seller & Store Support',
    description:
      'Storefronts, Seller Reputation & T1/T2/T3 tiers, KYC/KYB onboarding, stock, and order preparation.',
  },
  {
    id: 'trust_safety',
    label: 'Trust, Safety & Serious Complaints',
    description:
      'Account compromise, counterfeit/stolen hardware reports, and off-platform fraud attempts.',
  },
] as const

export const SUPPORT_CATEGORIES: Array<{
  id: SupportCategory
  label: string
  queue: string
  description: string
}> = [
  {
    id: 'orders_payments',
    label: 'Orders, Checkout & Buyer Protection',
    queue: 'customer_order_support',
    description:
      'How to buy, Paystack payments, order tracking, and 72-hour Buyer Protection.',
  },
  {
    id: 'delivery_pickup',
    label: 'Delivery, Logistics & Handover OTP',
    queue: 'delivery_operations',
    description:
      'Courier dispatch, 6-digit handover OTP inspection, pickup, and delivery issues.',
  },
  {
    id: 'returns_refunds',
    label: 'Disputes, Refunds, Warranties & Appeals',
    queue: 'payments_disputes',
    description:
      'Reporting defects, evidence review, Seller Protection, return shipping, and 7-day appeals.',
  },
  {
    id: 'seller_reputation_tiers',
    label: 'Seller Reputation & T1 / T2 / T3 Tiers',
    queue: 'seller_support',
    description:
      'How reputation scores work, T1/T2/T3 settlement schedules, and buyer reliability.',
  },
  {
    id: 'storefront_listings',
    label: 'Storefronts, Locations & Listing Rules',
    queue: 'seller_support',
    description:
      'Storefront profiles, general operating areas, specialisations, and listing standards.',
  },
  {
    id: 'seller_verification',
    label: 'Seller Verification & Onboarding',
    queue: 'trust_safety',
    description:
      'One-time KYC/KYB verification, NIN/CAC documents, and bank name matching.',
  },
  {
    id: 'account_security',
    label: 'Account, Login & Security',
    queue: 'trust_safety',
    description:
      'Google sign-in, password resets, RBAC permissions, and suspicious activity alerts.',
  },
  {
    id: 'policies_fees',
    label: 'Fees, Seller Plans, Ads & Payouts',
    queue: 'seller_support',
    description:
      'Free/Pro/Pro Max commissions, ₦250 extra listings, ad attribution, and bank settlements.',
  },
]

export const PRIORITY_SLA_HOURS: Record<
  SupportPriority,
  { label: string; hours: number; desc: string }
> = {
  P1: {
    label: 'P1 — Critical',
    hours: 1,
    desc: 'Account compromise, payment debited without order, fraud, or high-value dispute freeze.',
  },
  P2: {
    label: 'P2 — High',
    hours: 4,
    desc: 'Missing/delayed delivery, handover OTP problem, seller verification blocker, or damaged item.',
  },
  P3: {
    label: 'P3 — Medium',
    hours: 24,
    desc: 'Refund timeline inquiry, seller listing question, or storefront/tier review request.',
  },
  P4: {
    label: 'P4 — Low',
    hours: 48,
    desc: 'General platform how-to, specification inquiry, or feature guidance.',
  },
}

export const APPROVED_KNOWLEDGE_BASE: KnowledgeArticle[] = [
  {
    id: 'kb-how-to-buy',
    title: 'How to Purchase Products, Track Orders & Communicate with Sellers',
    category: 'orders_payments',
    audience: 'buyer',
    owner: 'BenchTech Operations',
    version: '1.3',
    lastReviewed: '2026-12-20',
    summary:
      'Step-by-step buyer guide: checking seller reputation & general location, paying safely on Paystack, tracking delivery, and messaging sellers.',
    content: [
      '1. Review Storefront & Reputation: Before ordering, check the seller’s verification badges, Seller Reputation score (0–100), Tier (T1/T2/T3), areas of specialisation, general operating area, delivery arrangements, and verified buyer reviews.',
      '2. Ask Before Buying: Use the on-platform Request to Buy / Enquiry form on any listing to clarify battery health, accessories, or warranty details—keep all payments and communication on BenchTech to retain Buyer Protection.',
      '3. Paystack Checkout & Tracking: Pay securely through Paystack. Track every verified stage (Paid -> Seller Confirmed -> Dispatched -> Handover Verified) in My Orders (/orders).',
      '4. Inspect Before Sharing Your OTP: Never share your private 6-digit Handover OTP until you have physically inspected the hardware against the seller-reported specs on your order page.',
    ],
    keywords: [
      'buy',
      'purchase',
      'track',
      'order',
      'communicate',
      'message',
      'seller',
      'checkout',
      'paystack',
    ],
  },
  {
    id: 'kb-buyer-protection',
    title: '72-Hour Buyer Protection System & Qualifying Complaints',
    category: 'orders_payments',
    audience: 'buyer',
    owner: 'Payments & Disputes Team',
    version: '2.0',
    lastReviewed: '2026-12-20',
    summary:
      'How the 3-day (72-hour) Buyer Protection countdown works, what issues qualify, and why open complaints stay protected until resolved.',
    content: [
      '1. When the 72-Hour Countdown Starts: Buyer Protection lasts three full days (72 hours) and begins ONLY after confirmed and OTP-verified delivery—never at dispatch or courier pickup.',
      '2. Qualifying Complaint Categories: Product not matching its description/specs, wrong product delivered, counterfeit or misrepresented device, damaged item, missing accessories/components, defective device, delivery reported without receipt, or other qualifying order problems.',
      '3. Active Complaints Never Expire Mid-Review: Any complaint submitted within the 72-hour period stays active until BenchTech investigates evidence from both parties and records a final resolution—even if the 72-hour clock passes while under review.',
      '4. Early Seller Settlement Never Removes Buyer Rights: Even when a T2 or T3 seller receives early settlement upon verified delivery, buyers retain their full 72-hour right to file a valid complaint and receive an approved refund.',
    ],
    keywords: [
      'buyer protection',
      '72 hours',
      '3 days',
      'complaint',
      'dispute',
      'countdown',
      'escrow',
      'inspection',
    ],
  },
  {
    id: 'kb-seller-protection-disputes',
    title: 'Seller Protection, Dispute Resolution, Return Shipping & Appeals',
    category: 'returns_refunds',
    audience: 'both',
    owner: 'Payments & Disputes Team',
    version: '2.0',
    lastReviewed: '2026-12-20',
    summary:
      'How BenchTech protects sellers against abusive claims, reviews two-sided evidence, assigns fault fairly, handles return shipping, and processes 7-day appeals.',
    content: [
      '1. Two-Sided Evidence Review: When a buyer opens a complaint with supporting evidence, the seller receives an email and dashboard notice with 48 hours to submit pre-dispatch photos, serial/IMEI logs, and counter-evidence.',
      '2. Protection Against Unjustified Reputation Penalties: Merely receiving a buyer complaint NEVER automatically lowers a seller’s reputation score. Only confirmed seller-fault decisions affect reputation metrics.',
      '3. Order-Level Payout Isolation & Fault Attribution: A dispute holds only unpaid funds on that specific order—unrelated undisputed orders settle normally. BenchTech assigns explicit responsibility (Seller, Delivery Provider, Buyer, or Shared) so courier transit damage is separated from seller fault.',
      '4. Return Logistics & Post-Inspection Warranties: For seller-caused defects or wrong items, the seller bears return logistics costs. Faults appearing after 72 hours fall under the seller’s stated Store Warranty or OEM Manufacturer Warranty (buyers can click Open Warranty Claim on completed orders).',
      '5. Formal 7-Day Appeals & Escalation: Both buyers and sellers receive written reasons for every decision and may submit a formal appeal within 7 days (or open a Support Escalation ticket here in the Help Centre).',
    ],
    keywords: [
      'seller protection',
      'dispute',
      'appeal',
      'abusive',
      'return',
      'shipping',
      'refund',
      'warranty',
      'escalate',
    ],
  },
  {
    id: 'kb-seller-reputation-tiers',
    title: 'Seller Reputation Score, Official T1 / T2 / T3 Tiers & Buyer Reputation',
    category: 'seller_reputation_tiers',
    audience: 'both',
    owner: 'Trust & Marketplace Operations',
    version: '2.0',
    lastReviewed: '2026-12-20',
    summary:
      'How the 0–100 Seller Reputation score is calculated across 7 verified factors, strict T1/T2/T3 settlement tiers (no T0 or rolling reserves), and privacy-safe Buyer Reputation.',
    content: [
      '1. 7 Data-Backed Reputation Factors: Seller Reputation (0–100) is calculated from real BenchTech records across Product Accuracy (22%), Order Fulfilment (18%), Customer Satisfaction from verified reviews (18%), Delivery Performance (15%), Dispute Conduct (10%), Consistency Over Time (9%), and Responsiveness (8%).',
      '2. Official 3-Tier Settlement Structure (No T0, No Rolling Reserves): T1 – Developing Seller receives 100% after the 72-hour Buyer Protection period; T2 – Established Seller receives 50% immediately after verified delivery and 50% after 72 hours; T3 – Trusted Seller receives 100% immediately after verified delivery (within 24 hours).',
      '3. Strictly Earned Promotion: T2 (≥ 80/100 score, ≥ 15 verified orders, ≤ 3% confirmed fault rate) and T3 (≥ 92/100 score, ≥ 50 verified orders, ≥ 4.7★ across ≥ 10 reviews, ≤ 1% confirmed fault rate, ≥ 3 active months) are earned solely through performance—subscriptions, ad spend, and registration age never grant higher tiers.',
      '4. Privacy-Safe Buyer Reputation: Sellers see verified account status, completed purchase count, and completion reliability on incoming orders—private complaints, personal data, and confidential risk signals are never exposed.',
    ],
    keywords: [
      'reputation',
      'score',
      'tier',
      't1',
      't2',
      't3',
      'settlement',
      'payout',
      'buyer reputation',
      'reviews',
    ],
  },
  {
    id: 'kb-storefront-listings',
    title: 'Managing Your Storefront, General Locations & Listing Requirements',
    category: 'storefront_listings',
    audience: 'seller',
    owner: 'Seller Experience Team',
    version: '1.1',
    lastReviewed: '2026-12-20',
    summary:
      'How to configure your business description, areas of specialisation, general operating area, delivery arrangements, and accurate device listings.',
    content: [
      '1. Storefront Profile (/seller/store): Provide a meaningful business description (40+ characters), select your Areas of Specialisation (Smartphones, Laptops, Networking, Gaming, etc.), and clearly describe your Delivery Arrangements and realistic non-guaranteed timeframes.',
      '2. General Operating Area Privacy: Select your general neighbourhood (e.g., Wuse, Abuja; Garki, Abuja; Gwarinpa, Abuja; Ikeja, Lagos) so buyers can filter nearby stores. Never enter exact shop numbers, street addresses, or private residential addresses in public storefront fields.',
      '3. Accurate Seller-Reported Listings: Disclose battery health and any known physical defects/repairs on used devices, affirm lawful ownership, and keep stock quantities accurate in Seller Inventory. Sellers must confirm and dispatch paid orders within 24 hours or report Unable to Fulfil promptly.',
    ],
    keywords: [
      'storefront',
      'location',
      'area',
      'specialisation',
      'listing',
      'battery',
      'defects',
      'delivery',
      '24h',
    ],
  },
  {
    id: 'kb-seller-verification',
    title: 'One-Time Seller Verification (KYC/KYB) vs. Transaction Performance',
    category: 'seller_verification',
    audience: 'both',
    owner: 'Trust & Compliance Desk',
    version: '1.2',
    lastReviewed: '2026-12-20',
    summary:
      'How one-time KYC/KYB onboarding works, what verification badges mean, and why verification is separate from Seller Reputation.',
    content: [
      '1. One-Time Onboarding: Sellers submit government ID, selfie, address proof, CAC documents (for registered businesses), and matching Nigerian bank details once at /seller/onboarding. Standard checks approve automatically while flagged extreme cases route to manual Admin review.',
      '2. Clear Distinction: Verification badges confirm identity, bank, or business registration checks completed—they are shown alongside (never in place of) a seller’s live Reputation Bar and Tier, and do not mean BenchTech independently inspected each individual device.',
      '3. Private KYC Document Storage: Identity and CAC documents are stored in private encrypted buckets accessible only to the seller and authorized BenchTech compliance admins via short-lived signed URLs.',
    ],
    keywords: [
      'kyc',
      'kyb',
      'verify',
      'verification',
      'nin',
      'cac',
      'badge',
      'onboarding',
      'seller',
    ],
  },
  {
    id: 'kb-delivery-handover',
    title: 'Delivery Options, Pre-Dispatch Evidence & 6-Digit Handover OTP',
    category: 'delivery_pickup',
    audience: 'both',
    owner: 'Delivery Operations',
    version: '1.2',
    lastReviewed: '2026-12-20',
    summary:
      'How sellers prepare pre-dispatch photos, how couriers complete OTP verification, and how delivery exceptions are handled.',
    content: [
      '1. Pre-Dispatch Evidence: Before handing an item to a courier, sellers capture condition photos, packaging photos, and serial/IMEI records inside Seller Orders.',
      '2. Private Buyer OTP: Only the buyer sees the 6-digit Handover OTP on their order page—never the seller. Couriers cannot complete handover without the buyer’s valid OTP after physical inspection.',
      '3. Exceptions & Unshipped Cancellations: Buyers can cancel unshipped orders for an automatic refund and stock restoration. Delivery exceptions hold seller payouts pending evidence review.',
    ],
    keywords: [
      'delivery',
      'courier',
      'otp',
      'handover',
      'pickup',
      'dispatch',
      'tracking',
      'rider',
    ],
  },
  {
    id: 'kb-account-security',
    title: 'Account Login, Google Sign-In, Staff Permissions & Security',
    category: 'account_security',
    audience: 'both',
    owner: 'Security & Support',
    version: '1.1',
    lastReviewed: '2026-12-20',
    summary:
      'Signing in with email or Google OAuth, password resets via admin@shopbenchtech.com, staff RBAC protections, and reporting compromised accounts.',
    content: [
      '1. Password Recovery & Notifications: Password resets and security/order alerts are delivered from admin@shopbenchtech.com via Zoho Mail / Supabase SMTP.',
      '2. Financial Staff RBAC: Delegated store/branch staff cannot alter payout bank details or request bank withdrawals unless explicitly granted finance permission by the business owner.',
      '3. Account Compromise (P1 Critical): If you suspect unauthorized access to your account or bank details, submit a P1 Trust & Safety ticket immediately.',
    ],
    keywords: [
      'login',
      'password',
      'reset',
      'google',
      'account',
      'rbac',
      'staff',
      'hacked',
      'security',
    ],
  },
  {
    id: 'kb-fees-commissions',
    title: 'Marketplace Fees, Seller Plans, Unlimited Listings & Advertising Rules',
    category: 'policies_fees',
    audience: 'seller',
    owner: 'Finance & Operations',
    version: '1.3',
    lastReviewed: '2026-12-20',
    summary:
      'Free, Pro, and Pro Max commission rates, ₦250 extra listings, plan expiry continuity, ad attribution rules, and post-payout recovery.',
    content: [
      '1. Commission & Listing Credits: Free sellers pay 7% commission (5 gifted listings); Pro Sellers (₦5,000/month, 25 gifted listings) and Pro Max Sellers (₦12,000/month, 75 gifted listings) pay 5% commission. Every seller can publish unlimited extra listings at ₦250 each.',
      '2. Plan Expiry Continuity: If a Pro or Pro Max plan expires, existing live listings are never deleted and open orders continue normally—commission reverts to 7% on new sales and pro-only tools pause until renewal.',
      '3. Advertising Rules: Pay-When-You-Sell charges 2.5% on orders attributed within 7 days (max one attribution per order; reversed on full refund). Sponsored Search uses prepaid click credits up to daily spend caps with bot/duplicate filtering.',
      '4. Bank Disbursements & Recovery: Withdrawn funds from your available Seller Wallet settle to your verified Nigerian bank account within 24 business hours. Post-payout refunds or chargebacks are recovered by offsetting available or future payouts.',
    ],
    keywords: [
      'fee',
      'commission',
      'pro',
      'pro max',
      'listing',
      'payout',
      'withdraw',
      'bank',
      'ads',
      'sponsored',
      'clawback',
    ],
  },
]
