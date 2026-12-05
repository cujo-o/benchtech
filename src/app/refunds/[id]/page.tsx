import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getAdminDb, isAdminProfile } from '@/lib/supabase/admin'
import { Navbar } from '@/components/Navbar'
import { Badge } from '@/components/ui/badge'
import { ArrowLeft, RotateCcw, AlertCircle } from 'lucide-react'

export const dynamic = 'force-dynamic'

export default async function RefundDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect(`/login?next=/refunds/${id}`)

  const adminDb = getAdminDb()
  const [{ data: refund }, { data: viewerProfile }] = await Promise.all([
    adminDb
      .from('refunds')
      .select('*, order:orders(id, order_number, buyer_id, seller_id)')
      .eq('id', id)
      .maybeSingle(),
    adminDb
      .from('profiles')
      .select('role, roles, is_admin')
      .eq('id', user.id)
      .maybeSingle(),
  ])

  if (!refund) notFound()

  const isAdmin = isAdminProfile(viewerProfile)
  const isOwner =
    refund.buyer_id === user.id ||
    refund.order?.buyer_id === user.id ||
    refund.order?.seller_id === user.id

  if (!isOwner && !isAdmin) {
    redirect('/orders')
  }

  const isApproved = Boolean(
    refund.approved_at ||
      refund.status === 'approved' ||
      refund.status === 'processing' ||
      refund.status === 'completed'
  )
  const isProcessing = Boolean(
    refund.processing_started_at ||
      refund.status === 'processing' ||
      refund.status === 'completed'
  )
  const isCompleted = refund.status === 'completed'

  return (
    <div className="min-h-dvh bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <Navbar />

      <main className="max-w-3xl mx-auto px-3.5 sm:px-6 py-6 sm:py-8 space-y-6">
        <div className="flex items-center gap-3">
          <Link
            href="/orders"
            className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
            aria-label="Back to Orders"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg sm:text-xl font-black flex items-center gap-2">
                <RotateCcw className="w-5 h-5 text-emerald-600" />
                <span>Refund Status</span>
              </h1>
              <Badge className="bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[10px] font-bold uppercase">
                {refund.status}
              </Badge>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Refund Reference #{refund.refund_number || refund.id.slice(0, 8)}
            </p>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
              Refund Amount
            </span>
            <span className="text-2xl sm:text-3xl font-black text-emerald-600 dark:text-emerald-400">
              ₦{Number(refund.amount || 0).toLocaleString()}
            </span>
          </div>
          <div className="sm:text-right text-xs text-slate-400">
            <span>Settlement Route</span>
            <p className="font-bold text-slate-900 dark:text-slate-100">
              Original Payment Method (Paystack)
            </p>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-6">
          <h2 className="text-xs font-black uppercase tracking-wider text-slate-400">
            Settlement Timeline
          </h2>

          <div className="space-y-6 relative pl-6 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200 dark:before:bg-slate-800">
            <div className="relative space-y-1">
              <div
                className={`absolute -left-6 top-0.5 w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                  isApproved
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-300'
                }`}
              >
                {isApproved ? '✓' : '1'}
              </div>
              <p className="text-xs font-black text-slate-900 dark:text-slate-100">
                Refund Request Reviewed
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {refund.approved_at
                  ? new Date(refund.approved_at).toLocaleString('en-NG')
                  : isApproved
                  ? 'Approved for processing'
                  : 'Queued for operations review'}
              </p>
            </div>

            <div className="relative space-y-1">
              <div
                className={`absolute -left-6 top-0.5 w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                  isProcessing
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-300'
                }`}
              >
                {isProcessing ? '✓' : '2'}
              </div>
              <p className="text-xs font-black text-slate-900 dark:text-slate-100">
                Submitted to Payment Provider
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Reversal submitted via Paystack. Bank settlement typically takes 1–5 business days.
              </p>
            </div>

            <div className="relative space-y-1">
              <div
                className={`absolute -left-6 top-0.5 w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                  isCompleted
                    ? 'bg-emerald-600 text-white'
                    : isProcessing
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-300'
                }`}
              >
                {isCompleted ? '✓' : '3'}
              </div>
              <p className="text-xs font-black text-slate-900 dark:text-slate-100">
                Credit to Originating Bank / Card
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Funds return to the originating debit card or bank account.
              </p>
            </div>

            <div className="relative space-y-1">
              <div
                className={`absolute -left-6 top-0.5 w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                  isCompleted
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-300'
                }`}
              >
                {isCompleted ? '✓' : '4'}
              </div>
              <p className="text-xs font-black text-slate-900 dark:text-slate-100">
                Completed
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Confirmation received from payment network.
              </p>
            </div>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 text-blue-600 shrink-0" />
            <span className="text-slate-600 dark:text-slate-300">
              If your refund has not reflected after 5 business days, contact support with your reference.
            </span>
          </div>
          <Link
            href="/help"
            className="font-bold text-blue-600 dark:text-blue-400 hover:underline shrink-0"
          >
            Contact Support &rarr;
          </Link>
        </div>
      </main>
    </div>
  )
}
