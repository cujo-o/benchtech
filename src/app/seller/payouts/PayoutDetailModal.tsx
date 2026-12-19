'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Eye, X, Download, AlertTriangle, Clock, CheckCircle2 } from 'lucide-react'

export interface PayoutOrderSummary {
  id: string
  order_number?: string | null
  created_at: string
  total_amount?: number | null
  amount?: number | null
  marketplace_fee?: number | null
  ad_fee?: number | null
  seller_payout?: number | null
  order_status?: string | null
  delivery_status?: string | null
  payout_status?: string | null
  dispute_status?: string | null
  protection_ends_at?: string | null
  early_payout_claimed?: boolean | null
  payment_reference?: string | null
  delivery_exception?: string | null
}

export function getPayoutStatusMeta(o: PayoutOrderSummary) {
  const isCancelled = o.order_status === 'cancelled' || o.payout_status === 'cancelled'
  const isRefunded = o.order_status === 'refunded'
  const isDisputed = Boolean(
    o.dispute_status && o.dispute_status !== 'none' && o.dispute_status !== 'resolved' && o.dispute_status !== 'closed'
  )

  if (isRefunded) {
    return {
      label: 'Reversed / Refunded',
      tone: 'bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300',
      reason: 'Order was refunded to the buyer. Seller payout was reversed.',
    }
  }
  if (isCancelled) {
    return {
      label: 'Cancelled',
      tone: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400',
      reason: o.delivery_exception || 'Order was cancelled before handover.',
    }
  }
  if (o.payout_status === 'paid') {
    return {
      label: 'Paid / Settled',
      tone: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
      reason: o.early_payout_claimed
        ? 'Settled via early payout release.'
        : 'Inspection period completed and net proceeds credited to your withdrawable balance.',
    }
  }
  if (isDisputed) {
    return {
      label: 'Disputed Hold',
      tone: 'bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300',
      reason:
        'An active buyer dispute is open on this order. Only this order’s proceeds are held pending review; your other undisputed orders settle normally.',
    }
  }
  if (o.payout_status === 'eligible') {
    return {
      label: 'Available for Payout',
      tone: 'bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300',
      reason: 'Inspection window completed. Funds are eligible for bank payout.',
    }
  }
  if (o.delivery_status === 'verified') {
    const ends = o.protection_ends_at
      ? new Date(o.protection_ends_at).toLocaleString('en-NG', {
          dateStyle: 'medium',
          timeStyle: 'short',
        })
      : 'after 72 hours'
    return {
      label: 'In 72h Inspection Hold',
      tone: 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
      reason: `Delivery verified via OTP. Funds are held during the 72-hour buyer inspection window (expected release: ${ends}).`,
    }
  }
  return {
    label: 'Pending Delivery',
    tone: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
    reason:
      o.delivery_exception ||
      'Awaiting courier handover and buyer 6-digit OTP verification before the 72-hour inspection window starts.',
  }
}

export function PayoutDetailModal({ order }: { order: PayoutOrderSummary }) {
  const [open, setOpen] = useState(false)
  const gross = Number(order.total_amount || order.amount || 0)
  const fee = Number(order.marketplace_fee || 0)
  const adFee = Number(order.ad_fee || 0)
  const net = Number(order.seller_payout || 0)
  const meta = getPayoutStatusMeta(order)

  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        onClick={() => setOpen(true)}
        className="text-xs font-bold rounded-xl h-8 px-2.5 text-slate-600 dark:text-slate-300 hover:text-blue-600 gap-1 cursor-pointer"
      >
        <Eye className="w-3.5 h-3.5" />
        <span>Details</span>
      </Button>

      {open && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 whitespace-normal text-left"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xl space-y-4 text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  Order Proceeds Breakdown
                </h3>
                <p className="text-[11px] font-mono text-slate-400 mt-0.5">
                  {order.order_number || order.id.slice(0, 10)} &bull;{' '}
                  {new Date(order.created_at).toLocaleDateString('en-NG')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-slate-500 font-semibold">Settlement State</span>
              <Badge className={`text-[10px] font-bold ${meta.tone}`}>{meta.label}</Badge>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800 space-y-2">
              <div className="flex justify-between">
                <span className="text-slate-500">Gross Order Value</span>
                <span className="font-bold text-slate-900 dark:text-white">
                  ₦{gross.toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Marketplace Commission</span>
                <span className="font-semibold text-red-600 dark:text-red-400">
                  -₦{fee.toLocaleString()}
                </span>
              </div>
              {adFee > 0 && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Attributed Ad Fee</span>
                  <span className="font-semibold text-amber-600 dark:text-amber-400">
                    -₦{adFee.toLocaleString()}
                  </span>
                </div>
              )}
              <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-slate-700 text-sm">
                <span className="font-black text-slate-900 dark:text-white">
                  Net Seller Proceeds
                </span>
                <span className="font-black text-emerald-600 dark:text-emerald-400">
                  ₦{net.toLocaleString()}
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-blue-50/60 dark:bg-blue-950/30 border border-blue-200/70 dark:border-blue-900 flex items-start gap-2.5 text-[11px] text-slate-700 dark:text-slate-300 leading-relaxed">
              {meta.label.includes('Disputed') || meta.label.includes('Reversed') ? (
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              ) : meta.label.includes('Paid') ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <Clock className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
              )}
              <span>{meta.reason}</span>
            </div>

            <div className="space-y-1 text-[11px] text-slate-500">
              <div className="flex justify-between">
                <span>Expected Payout Release:</span>
                <strong className="text-slate-800 dark:text-slate-200">
                  {order.protection_ends_at
                    ? new Date(order.protection_ends_at).toLocaleString('en-NG', {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      })
                    : '72h after verified delivery'}
                </strong>
              </div>
              {order.payment_reference && (
                <div className="flex justify-between">
                  <span>Payment Reference:</span>
                  <strong className="font-mono text-slate-700 dark:text-slate-300">
                    {order.payment_reference}
                  </strong>
                </div>
              )}
            </div>

            <div className="flex justify-end pt-1">
              <Button
                type="button"
                size="sm"
                onClick={() => setOpen(false)}
                className="bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 text-white text-xs font-bold rounded-xl h-9 px-4 cursor-pointer"
              >
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

export function PayoutStatementCsvButton({ orders }: { orders: PayoutOrderSummary[] }) {
  function handleDownload() {
    const header = [
      'Order Number',
      'Date',
      'Gross Amount (NGN)',
      'Marketplace Fee (NGN)',
      'Ad Fee (NGN)',
      'Net Seller Payout (NGN)',
      'Status',
      'Expected Release',
      'Payment Reference',
    ]
    const rows = orders.map((o) => {
      const meta = getPayoutStatusMeta(o)
      return [
        o.order_number || o.id.slice(0, 8),
        new Date(o.created_at).toISOString().slice(0, 10),
        Number(o.total_amount || o.amount || 0),
        Number(o.marketplace_fee || 0),
        Number(o.ad_fee || 0),
        Number(o.seller_payout || 0),
        meta.label,
        o.protection_ends_at
          ? new Date(o.protection_ends_at).toISOString().slice(0, 10)
          : 'Pending delivery',
        o.payment_reference || '',
      ]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(',')
    })

    const csv = [header.join(','), ...rows].join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `benchtech-payout-statement-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      disabled={orders.length === 0}
      onClick={handleDownload}
      className="text-xs font-bold rounded-xl h-10 border-slate-200 dark:border-slate-700 gap-1.5 cursor-pointer"
    >
      <Download className="w-3.5 h-3.5 text-emerald-600" />
      <span>Download CSV Statement</span>
    </Button>
  )
}
