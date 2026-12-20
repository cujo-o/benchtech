import Link from 'next/link'
import { Navbar } from '@/components/Navbar'
import { Lock, Mail, ArrowLeft } from 'lucide-react'
import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Privacy Policy | BenchTech',
  description:
    'Official Privacy Policy, NDPA Compliance, Location & Reputation Privacy Controls, and Google OAuth Data Usage Disclosure for BenchTech (shopbenchtech.com).',
}

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      <Navbar />

      <main className="max-w-4xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8 text-xs sm:text-sm leading-relaxed">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-blue-600"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to BenchTech
        </Link>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-10 shadow-xs space-y-6">
          <div className="border-b border-slate-100 dark:border-slate-800 pb-5 space-y-2">
            <div className="inline-flex items-center gap-2 text-blue-600 dark:text-blue-400 font-bold text-xs">
              <Lock className="w-4 h-4" /> Official Privacy &amp; Data Protection Policy
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
              BenchTech Privacy Policy
            </h1>
            <p className="text-xs text-slate-400">
              Last Updated: December 20, 2026 &bull; Website: https://shopbenchtech.com
            </p>
          </div>

          <section className="space-y-2">
            <h2 className="text-base font-black text-slate-900 dark:text-white">
              1. Overview &amp; Scope
            </h2>
            <p className="text-slate-600 dark:text-slate-300">
              BenchTech Technologies (&quot;BenchTech&quot;, &quot;we&quot;, &quot;our&quot;, or &quot;us&quot;) operates the BenchTech online electronics marketplace at <code>https://shopbenchtech.com</code>. This Privacy Policy explains what personal data we collect from buyers, sellers, and delivery partners, why we collect it, how we protect it, and your rights under the Nigeria Data Protection Act (NDPA) and Google OAuth API policies.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-black text-slate-900 dark:text-white">
              2. Data We Collect (Including Google Sign-In Data)
            </h2>
            <ul className="list-disc pl-5 space-y-1.5 text-slate-600 dark:text-slate-300">
              <li>
                <strong>Google OAuth User Data:</strong> When you choose &quot;Continue with Google&quot;, we collect your basic Google profile details: full name, email address, and profile picture URL (<code>openid</code>, <code>email</code>, and <code>profile</code> scopes). We never request access to your contacts, Gmail messages, Google Drive, or calendar.
              </li>
              <li>
                <strong>Account, Order &amp; Dispute Data:</strong> Phone numbers, delivery destinations, order references, private handover OTP codes, pre-dispatch/handover evidence photos, verified buyer reviews, dispute/appeal records, and customer support messages.
              </li>
              <li>
                <strong>Seller Verification &amp; Storefront Data:</strong> For sellers, we collect private KYC/KYB onboarding documents (government ID, live selfie, CAC documents, address proof, and payout bank details) separately from public storefront details (business name, description, specialisations, general operating area, and delivery arrangements).
              </li>
              <li>
                <strong>Anti-Fraud &amp; Analytics Signals:</strong> Short-lived hashed session/IP signals used strictly to filter automated bots and rapid duplicate clicks in product views and Sponsored Search billing.
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-black text-slate-900 dark:text-white">
              3. Location Privacy &amp; Buyer / Seller Reputation Privacy
            </h2>
            <ul className="list-disc pl-5 space-y-1.5 text-slate-600 dark:text-slate-300">
              <li>
                <strong>General Operating Area Only:</strong> Public seller storefronts display only the seller&apos;s chosen general neighbourhood/operating area (e.g., Wuse, Abuja or Gwarinpa, Abuja) for buyer convenience. Private residential addresses, street numbers, and KYC address proofs are never displayed publicly.
              </li>
              <li>
                <strong>Buyer Reputation Privacy:</strong> To help sellers assess order reliability without violating buyer privacy, sellers handling a buyer&apos;s order see only high-level verified reliability indicators (account verified status, completed order count, and completion rate). Private complaints, sensitive personal information, and confidential internal fraud indicators are never publicly exposed.
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-black text-slate-900 dark:text-white">
              4. How We Use &amp; Share Data (Service Providers)
            </h2>
            <ul className="list-disc pl-5 space-y-1.5 text-slate-600 dark:text-slate-300">
              <li>Authentication and database hosting via Supabase with Row-Level Security and private signed-URL buckets for KYC documents.</li>
              <li>Payment processing via Paystack (BenchTech never stores full debit/credit card numbers) and T1/T2/T3 seller payout settlement.</li>
              <li>Transactional order, delivery, Buyer Protection, dispute, appeal, payout, and tier notifications sent from <code>admin@shopbenchtech.com</code> via Zoho Mail / Supabase SMTP.</li>
              <li>Compare Specs AI Advisor receives only public listing specifications and your comparison question—private account, KYC, or order personal data is never sent to AI models.</li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-black text-slate-900 dark:text-white">
              5. Security, Google Limited Use Compliance &amp; User Rights
            </h2>
            <p className="text-slate-600 dark:text-slate-300">
              BenchTech&apos;s use and transfer of information received from Google APIs adheres to the Google API Services User Data Policy, including Limited Use requirements. We never sell personal data to third parties or use Google OAuth data for third-party advertising. Data is encrypted in transit (HTTPS/TLS) and at rest, protected by least-privilege financial RBAC checks and audit logs.
            </p>
            <p className="text-slate-600 dark:text-slate-300">
              You have the right to access, correct, export, or request deletion of your personal data at any time via <Link href="/settings" className="text-blue-600 underline">Account Settings</Link> or by contacting us at:
            </p>
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-4 text-xs font-bold">
              <span className="flex items-center gap-1.5">
                <Mail className="w-4 h-4 text-blue-600" /> admin@shopbenchtech.com
              </span>
              <span>&bull;</span>
              <span>benchtech44@gmail.com</span>
              <span>&bull;</span>
              <span>Abuja, FCT, Nigeria</span>
            </div>
          </section>
        </div>
      </main>
    </div>
  )
}
