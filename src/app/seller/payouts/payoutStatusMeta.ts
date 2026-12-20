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
  early_payout_percentage?: number | null
  payment_reference?: string | null
  delivery_exception?: string | null
}

export function getPayoutStatusMeta(o: PayoutOrderSummary) {
  const isCancelled =
    o.order_status === 'cancelled' || o.payout_status === 'cancelled'
  const isRefunded = o.order_status === 'refunded'
  const isDisputed = Boolean(
    o.dispute_status &&
      o.dispute_status !== 'none' &&
      o.dispute_status !== 'resolved' &&
      o.dispute_status !== 'closed'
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
        ? 'Settled via T3 immediate release upon verified delivery. Buyer 72-hour protection remains active.'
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

    if (o.early_payout_claimed && Number(o.early_payout_percentage || 0) > 0) {
      const pct = Math.min(99, Math.round(Number(o.early_payout_percentage || 50)))
      return {
        label: `${pct}% Released • ${100 - pct}% in 72h Hold`,
        tone: 'bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300',
        reason: `Delivery verified. ${pct}% of net proceeds was credited immediately under T2 settlement; the remaining ${100 - pct}% releases after the 72-hour Buyer Protection window (${ends}).`,
      }
    }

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
