import Link from 'next/link'
import { Navbar } from '@/components/Navbar'
import { FileText, ArrowLeft, Mail } from 'lucide-react'
import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Terms of Service | BenchTech Abuja',
  description:
    'Marketplace Terms of Service, 72-Hour Buyer Protection Hold, Returns & Warranties, Seller Plans, and Advertising Rules on BenchTech.',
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

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-10 shadow-xs space-y-6">
          <div className="border-b border-slate-100 dark:border-slate-800 pb-5 space-y-2">
            <div className="inline-flex items-center gap-2 text-blue-600 dark:text-blue-400 font-bold text-xs">
              <FileText className="w-4 h-4" /> Marketplace Terms &amp; Operating Rules
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
              BenchTech Terms of Service
            </h1>
            <p className="text-xs text-slate-400">
              Effective Date: December 19, 2026 &bull; BenchTech Technologies (Abuja, FCT, Nigeria)
            </p>
          </div>

          <section className="space-y-2">
            <h2 className="text-base font-black text-slate-900 dark:text-white">
              1. Marketplace Role, Seller Verification &amp; Listing Accuracy
            </h2>
            <p className="text-slate-600 dark:text-slate-300">
              BenchTech operates an online electronics marketplace connecting buyers and independent merchants in Abuja. BenchTech is not the seller of record for third-party listings. Sellers complete one-time Individual KYC or Registered Business KYB onboarding (identity check, address verification, Nigerian bank account name matching, and CAC registration where applicable). Storefront verification badges identify the specific onboarding checks completed and do not constitute an independent laboratory certification of individual hardware units.
            </p>
            <p className="text-slate-600 dark:text-slate-300">
              All product specifications, battery health figures, and condition notes are <strong>seller-reported</strong>. Sellers must affirm lawful ownership of every device listed, provide accurate IMEI/serial details where required, and disclose known physical defects, replaced parts, or battery health on used devices.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-black text-slate-900 dark:text-white">
              2. Protected Payments, Handover OTP &amp; 72-Hour Buyer Protection Hold
            </h2>
            <p className="text-slate-600 dark:text-slate-300">
              Online payments are processed through Paystack. Net seller proceeds remain under BenchTech&apos;s <strong>72-Hour Buyer Protection Hold</strong> until physical delivery is confirmed using the buyer&apos;s private 6-digit Handover OTP and the 72-hour post-delivery inspection window completes without an active dispute. Buyers should inspect the physical hardware against recorded listing specifications before sharing their Handover OTP with a courier.
            </p>
            <p className="text-slate-600 dark:text-slate-300">
              This 72-hour inspection hold is a platform settlement safeguard and does not limit any statutory consumer rights under applicable Nigerian law or any separate store or manufacturer warranty.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-black text-slate-900 dark:text-white">
              3. Seller Fulfilment SLA &amp; Non-Fulfilment Refunds
            </h2>
            <p className="text-slate-600 dark:text-slate-300">
              Once a buyer completes payment, the seller is expected to confirm stock availability and submit pre-dispatch evidence within <strong>24 hours</strong>. If a seller cannot fulfil an order before dispatch, the seller must report non-fulfilment promptly so the order is cancelled, listing stock is updated, and an approved full refund is issued to the buyer.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-black text-slate-900 dark:text-white">
              4. Disputes, Return Shipping, Fault Attribution &amp; Warranties
            </h2>
            <ul className="list-disc pl-5 space-y-1.5 text-slate-600 dark:text-slate-300">
              <li>
                <strong>Order-Level Dispute Isolation:</strong> Opening a dispute within the 72-hour inspection window holds payout only for that disputed order; a seller&apos;s unrelated undisputed orders settle normally.
              </li>
              <li>
                <strong>Evidence, Response Window &amp; Appeals:</strong> Sellers have 48 hours to submit pre-dispatch photos, serial records, or response evidence. BenchTech Operations records fault attribution (seller, delivery provider, buyer, or shared/undetermined). Either party may submit a formal appeal within 7 days of an arbitration decision.
              </li>
              <li>
                <strong>Return Logistics Costs:</strong> Where a return is approved due to an undisclosed defect, counterfeit/locked hardware, or wrong item sent by the seller, the seller bears return logistics costs. Verified transit damage caused by a delivery provider is separated from seller fault.
              </li>
              <li>
                <strong>Post-Inspection Warranties:</strong> Faults arising after the 72-hour inspection window fall under the seller&apos;s stated <strong>Store Warranty</strong> (recorded on the product page) or the <strong>OEM Manufacturer Warranty</strong>. Buyers can initiate a Warranty Support Claim from their order page.
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-black text-slate-900 dark:text-white">
              5. Seller Plans, Listing Credits, Plan Continuity &amp; Clawback Recovery
            </h2>
            <ul className="list-disc pl-5 space-y-1.5 text-slate-600 dark:text-slate-300">
              <li>
                <strong>Commission &amp; Listing Fees:</strong> Free sellers pay 7% commission on completed orders and receive 5 gifted listings. Pro Sellers (₦5,000/month, 25 gifted listings) and Pro Max Sellers (₦12,000/month, 75 gifted listings) pay 5% commission. All sellers may publish unlimited extra listings at ₦250 per listing.
              </li>
              <li>
                <strong>Plan Expiry &amp; Listing Continuity:</strong> If a paid Pro or Pro Max plan expires without renewal, existing live listings are never deleted and active orders continue fulfilling normally. Marketplace commission reverts to 7% on new sales and pro-only tools pause until renewal.
              </li>
              <li>
                <strong>Post-Payout Refunds &amp; Chargebacks:</strong> If a verified refund or Paystack chargeback occurs after a seller&apos;s payout has already been released, BenchTech may offset the recovery amount against the seller&apos;s available or future payout balances and require settlement of any remaining shortfall.
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-black text-slate-900 dark:text-white">
              6. Marketplace Advertising &amp; Promotional Pricing Rules
            </h2>
            <ul className="list-disc pl-5 space-y-1.5 text-slate-600 dark:text-slate-300">
              <li>
                <strong>Pay-When-You-Sell Promotions:</strong> Charged at 2.5% on completed orders attributed within a 7-day attribution window while the campaign is active (maximum one attribution per order). If an attributed order is cancelled or fully refunded, the ad attribution charge is reversed.
              </li>
              <li>
                <strong>Sponsored Search (CPC):</strong> Billed from the seller&apos;s prepaid promotion wallet up to daily spending caps, with automated bot and rapid-duplicate click filtering. Daily budgets cap spend and do not guarantee specific impression, click, or sales volumes.
              </li>
              <li>
                <strong>Genuine Deals:</strong> Promotional strikethrough prices must reflect a genuine prior price (capped at 80% discount) and automatically revert to regular pricing when their scheduled expiry date passes.
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-black text-slate-900 dark:text-white">
              7. Prohibition of Off-Platform Transactions &amp; Contact
            </h2>
            <p className="text-slate-600 dark:text-slate-300">
              Attempting to move buyers off BenchTech or embedding phone numbers, WhatsApp links, or external payment links inside product listings is prohibited, voids BenchTech Buyer Protection, and may result in listing removal or account suspension.
            </p>
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-3 text-xs font-bold">
              <span className="flex items-center gap-1.5">
                <Mail className="w-4 h-4 text-blue-600" /> admin@shopbenchtech.com
              </span>
              <span>&bull;</span>
              <Link href="/help" className="text-blue-600 dark:text-blue-400 hover:underline">
                BenchTech Help &amp; Support Desk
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
