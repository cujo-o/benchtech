import Link from 'next/link'
import { Navbar } from '@/components/Navbar'
import { FileText, ArrowLeft, Mail } from 'lucide-react'
import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Terms of Service & Marketplace Policies | BenchTech',
  description:
    'BenchTech Terms of Service, 72-Hour Buyer Protection Policy, Seller Protection Policy, T1/T2/T3 Settlement Tiers, Reputation Rules, and Appeals Procedure.',
}

export default function TermsOfServicePage() {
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

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-10 shadow-xs space-y-7">
          <div className="border-b border-slate-100 dark:border-slate-800 pb-5 space-y-2">
            <div className="inline-flex items-center gap-2 text-blue-600 dark:text-blue-400 font-bold text-xs">
              <FileText className="w-4 h-4" /> Official Marketplace Terms, Buyer Protection &amp; Seller Protection
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
              BenchTech Terms of Service &amp; Protection Policies
            </h1>
            <p className="text-xs text-slate-400">
              Effective Date: December 20, 2026 &bull; BenchTech Technologies (Abuja, FCT, Nigeria)
            </p>
          </div>

          <section className="space-y-2">
            <h2 className="text-base font-black text-slate-900 dark:text-white">
              1. Marketplace Role, Verification &amp; Buyer / Seller Responsibilities
            </h2>
            <p className="text-slate-600 dark:text-slate-300">
              BenchTech operates an online electronics marketplace connecting buyers with independent merchants. BenchTech is not the seller of record for third-party listings. Sellers complete one-time Individual KYC or Registered Business KYB verification (identity check, address check, bank account name matching, and CAC registration where applicable). Verification badges show completed identity/business checks and are strictly distinct from transaction performance—a verification badge does not mean BenchTech independently inspected or guaranteed every hardware unit.
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-slate-600 dark:text-slate-300">
              <li>
                <strong>Seller Responsibilities:</strong> Maintain a truthful storefront profile (meaningful business description, specialisations, general operating area without exposing private/exact shop addresses, and realistic non-guaranteed delivery arrangements), list accurate seller-reported specifications, disclose battery condition and known defects on used devices, affirm lawful ownership, and confirm/dispatch paid orders within 24 hours or report non-fulfilment promptly.
              </li>
              <li>
                <strong>Buyer Responsibilities:</strong> Provide accurate delivery details, inspect physical condition and recorded specs before sharing the private 6-digit Handover OTP, keep transactions on BenchTech, and submit truthful evidence if opening a complaint.
              </li>
              <li>
                <strong>Prohibited Products &amp; Activities:</strong> Counterfeit, stolen, iCloud/MDM-locked, or misrepresented electronics, fake discounts, review manipulation, abusive/fraudulent claims, and off-platform payment solicitation (embedding phone numbers or external payment links in listings) are strictly prohibited and void Buyer Protection.
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-black text-slate-900 dark:text-white">
              2. Buyer Protection Policy (72-Hour Post-Delivery Period)
            </h2>
            <p className="text-slate-600 dark:text-slate-300">
              Online payments are processed through Paystack. BenchTech provides a <strong>three-day (72-hour) Buyer Protection period</strong> that begins <strong>only after confirmed and OTP-verified delivery</strong>—never at dispatch or courier pickup.
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-slate-600 dark:text-slate-300">
              <li>
                <strong>Qualifying Issues:</strong> Product not matching its description or specs, wrong product delivered, counterfeit or misrepresented product, damaged item, missing accessories/components, defective product, non-delivery despite reported delivery, or other qualifying order problems.
              </li>
              <li>
                <strong>Active Complaints Stay Protected:</strong> Complaints submitted with supporting evidence within the 72-hour window remain active until BenchTech investigates and resolves them—even if 72 hours elapses during review.
              </li>
              <li>
                <strong>Early Seller Settlement Never Limits Buyer Rights:</strong> Even where a T2 or T3 seller receives early payout after verified delivery, buyers retain their full 72-hour right to file a valid complaint and receive an approved refund.
              </li>
              <li>
                <strong>Post-Inspection Warranties &amp; Statutory Rights:</strong> This 72-hour safeguard does not limit statutory consumer rights under Nigerian law. Faults arising after 72 hours fall under the seller&apos;s stated <strong>Store Warranty</strong> or the <strong>OEM Manufacturer Warranty</strong>.
              </li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-base font-black text-slate-900 dark:text-white">
              3. Official Seller Settlement Tiers (T1, T2 &amp; T3) &amp; Reputation System
            </h2>
            <p className="text-slate-600 dark:text-slate-300">
              BenchTech operates strictly three performance-earned seller tiers (<strong>T1, T2, and T3</strong>—there is no T0 and rolling reserve percentages are not used). Seller tier promotion depends exclusively on verified transaction history, reputation score (0–100 across 7 marketplace data pillars), product accuracy, fulfilment reliability, verified buyer satisfaction, and clean dispute conduct. Subscriptions, advertising spend, and account age never grant tier upgrades.
            </p>
            <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase text-[10px]">
                  <tr>
                    <th className="p-3 font-black">Tier</th>
                    <th className="p-3 font-black">Classification</th>
                    <th className="p-3 font-black">Official Payment Arrangement</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-300">
                  <tr>
                    <td className="p-3 font-black text-slate-900 dark:text-white">T1</td>
                    <td className="p-3 font-semibold">Developing Seller</td>
                    <td className="p-3">100% released after the 72-hour Buyer Protection period.</td>
                  </tr>
                  <tr>
                    <td className="p-3 font-black text-slate-900 dark:text-white">T2</td>
                    <td className="p-3 font-semibold">Established Seller</td>
                    <td className="p-3">50% released immediately after verified delivery; remaining 50% released after the 72-hour Buyer Protection period.</td>
                  </tr>
                  <tr>
                    <td className="p-3 font-black text-slate-900 dark:text-white">T3</td>
                    <td className="p-3 font-semibold">Trusted Seller</td>
                    <td className="p-3">100% released immediately after verified delivery (within 24 hours).</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="text-slate-600 dark:text-slate-300">
              <strong>Post-Payout Refund &amp; Chargeback Recovery:</strong> If a verified refund or chargeback is approved after funds have already been released to a seller (including T2/T3 early releases), BenchTech offsets the recovery amount against the seller&apos;s available or future payout balances and requires settlement of any remaining shortfall.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-black text-slate-900 dark:text-white">
              4. Seller Protection Policy, Dispute Resolution &amp; Appeals
            </h2>
            <ul className="list-disc pl-5 space-y-1.5 text-slate-600 dark:text-slate-300">
              <li>
                <strong>Protection Against Abusive Claims &amp; Unjustified Penalties:</strong> A buyer submitting an allegation never automatically lowers a seller&apos;s reputation score. BenchTech distinguishes between unverified complaints and confirmed seller failures, and penalizes abusive or fraudulent buyer claims.
              </li>
              <li>
                <strong>Right to Respond &amp; Evidence Review:</strong> Sellers are notified immediately when a complaint is opened and receive 48 hours to submit pre-dispatch photos, serial records, and written responses. BenchTech reviews both sides&apos; evidence before assigning fault attribution (Seller, Delivery Provider, Buyer, or Shared).
              </li>
              <li>
                <strong>Order-Level Hold Isolation:</strong> Qualifying complaints restrict unpaid funds only on the disputed order; unrelated undisputed orders continue settling normally.
              </li>
              <li>
                <strong>Return Shipping Responsibility:</strong> Sellers bear return logistics costs for confirmed seller-caused defects, counterfeit items, or wrong items sent. Verified courier transit damage is separated from seller liability.
              </li>
              <li>
                <strong>Transparent Appeals &amp; Enforcement:</strong> Both parties receive clear decision explanations and have <strong>7 days</strong> to submit a formal appeal. Repeated policy breaches, fraud, or refusal to honour confirmed obligations may result in tier demotion, payout restriction, listing removal, or account suspension/termination.
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-black text-slate-900 dark:text-white">
              5. Seller Plans, Listing Credits, Plan Continuity &amp; Advertising Rules
            </h2>
            <ul className="list-disc pl-5 space-y-1.5 text-slate-600 dark:text-slate-300">
              <li>
                <strong>Commissions &amp; Unlimited Extra Listings:</strong> Free sellers pay 7% commission (5 gifted listings); Pro Sellers (₦5,000/month, 25 gifted listings) and Pro Max Sellers (₦12,000/month, 75 gifted listings) pay 5% commission. All sellers can publish unlimited extra listings at ₦250 each.
              </li>
              <li>
                <strong>Plan Expiry Continuity:</strong> When a Pro or Pro Max plan expires, live listings are never deleted and open orders continue fulfilling normally; commission reverts to 7% on new sales and pro-only tools pause until renewal.
              </li>
              <li>
                <strong>Advertising &amp; Genuine Deals:</strong> Pay-When-You-Sell charges 2.5% on attributed orders within a 7-day window (max one attribution per order; reversed on full refund). Sponsored Search bills prepaid click credits up to daily budget caps with bot/duplicate click filtering and no guaranteed click/sales volume. Promotional discounts must reflect genuine prior prices (≤ 80% off) and expire automatically.
              </li>
            </ul>
          </section>

          <section className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <h2 className="text-base font-black text-slate-900 dark:text-white">
              6. Contact &amp; Escalation
            </h2>
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-3 text-xs font-bold">
              <span className="flex items-center gap-1.5">
                <Mail className="w-4 h-4 text-blue-600" /> admin@shopbenchtech.com
              </span>
              <span>&bull;</span>
              <Link href="/help" className="text-blue-600 dark:text-blue-400 hover:underline">
                BenchTech Help Centre &amp; Escalation Desk
              </Link>
              <span>&bull;</span>
              <span>Abuja, FCT, Nigeria</span>
            </div>
          </section>
        </div>
      </main>
    </div>
  )
}
