import { getAdminDb } from '@/lib/supabase/admin'

export interface OrderFinancialSplit {
  grossAmount: number
  productSubtotal: number
  deliveryFee: number
  deliveryPartnerEarning: number
  platformLogisticsShare: number
  marketplaceCommissionRate: number
  marketplaceFee: number
  adFeeRate: number
  adFee: number
  netSellerPayout: number
}

/**
 * Payment + Delivery Spec §22 & §23:
 * Delivery charges and delivery-partner earnings are accounted separately from
 * the seller's product payout. Commission applies ONLY to the product subtotal,
 * never to the delivery fee.
 */
export function calculateOrderSplit(params: {
  amount: number
  deliveryFee?: number
  deliveryPartnerSplitPercent?: number
  isProSeller: boolean
  isAttributedAd: boolean
  standardCommissionRate?: number
  proCommissionRate?: number
  promoteAdFeeRate?: number
}): OrderFinancialSplit {
  const grossAmount = Math.max(0, Math.round(Number(params.amount) || 0))
  const deliveryFee = Math.max(
    0,
    Math.min(grossAmount, Math.round(Number(params.deliveryFee || 0)))
  )
  const productSubtotal = Math.max(0, grossAmount - deliveryFee)

  const partnerSplitPct = Math.max(
    0,
    Math.min(100, Number(params.deliveryPartnerSplitPercent ?? 80))
  )
  const deliveryPartnerEarning =
    deliveryFee > 0 ? Math.round((deliveryFee * partnerSplitPct) / 100) : 0
  const platformLogisticsShare = Math.max(
    0,
    deliveryFee - deliveryPartnerEarning
  )

  const commissionRate = params.isProSeller
    ? (params.proCommissionRate ?? 5.0)
    : (params.standardCommissionRate ?? 7.0)
  const marketplaceFee = Math.round((productSubtotal * commissionRate) / 100)

  const adFeeRate = params.isAttributedAd ? (params.promoteAdFeeRate ?? 2.5) : 0
  const adFee = Math.round((productSubtotal * adFeeRate) / 100)

  const netSellerPayout = Math.max(0, productSubtotal - marketplaceFee - adFee)

  return {
    grossAmount,
    productSubtotal,
    deliveryFee,
    deliveryPartnerEarning,
    platformLogisticsShare,
    marketplaceCommissionRate: commissionRate,
    marketplaceFee,
    adFeeRate,
    adFee,
    netSellerPayout,
  }
}

/**
 * Record immutable debit/credit journal entries for order escrow capture.
 */
export async function recordOrderPaymentCaptureLedger(params: {
  orderId: string
  buyerId: string
  sellerId: string
  split: OrderFinancialSplit
  paymentReference: string
}) {
  const supabase = getAdminDb()
  const { orderId, buyerId, sellerId, split, paymentReference } = params

  const entries = [
    {
      order_id: orderId,
      buyer_id: buyerId,
      seller_id: sellerId,
      transaction_type: 'payment_captured',
      account: 'escrow_holding',
      entry_type: 'debit',
      amount: split.grossAmount,
      idempotency_key: `capture_escrow_debit_${orderId}_${paymentReference}`,
      reference: paymentReference,
    },
    {
      order_id: orderId,
      buyer_id: buyerId,
      seller_id: sellerId,
      transaction_type: 'marketplace_fee',
      account: 'platform_revenue',
      entry_type: 'credit',
      amount: split.marketplaceFee,
      idempotency_key: `capture_platform_fee_${orderId}_${paymentReference}`,
      reference: paymentReference,
    },
    ...(split.deliveryPartnerEarning > 0
      ? [
          {
            order_id: orderId,
            buyer_id: buyerId,
            seller_id: sellerId,
            transaction_type: 'delivery_partner_payable',
            account: 'delivery_partner_payable',
            entry_type: 'credit',
            amount: split.deliveryPartnerEarning,
            idempotency_key: `capture_delivery_partner_${orderId}_${paymentReference}`,
            reference: paymentReference,
          },
        ]
      : []),
    ...(split.platformLogisticsShare > 0
      ? [
          {
            order_id: orderId,
            buyer_id: buyerId,
            seller_id: sellerId,
            transaction_type: 'logistics_platform_fee',
            account: 'platform_revenue',
            entry_type: 'credit',
            amount: split.platformLogisticsShare,
            idempotency_key: `capture_logistics_share_${orderId}_${paymentReference}`,
            reference: paymentReference,
          },
        ]
      : []),
    ...(split.adFee > 0
      ? [
          {
            order_id: orderId,
            buyer_id: buyerId,
            seller_id: sellerId,
            transaction_type: 'ad_fee',
            account: 'ad_revenue',
            entry_type: 'credit',
            amount: split.adFee,
            idempotency_key: `capture_ad_fee_${orderId}_${paymentReference}`,
            reference: paymentReference,
          },
        ]
      : []),
    {
      order_id: orderId,
      buyer_id: buyerId,
      seller_id: sellerId,
      transaction_type: 'seller_payable',
      account: 'seller_payable',
      entry_type: 'credit',
      amount: split.netSellerPayout,
      idempotency_key: `capture_seller_payable_${orderId}_${paymentReference}`,
      reference: paymentReference,
    },
  ]

  const { error } = await supabase.from('financial_ledger').insert(entries)
  if (error && !error.message.includes('duplicate key')) {
    console.error('Failed to post ledger capture entries:', error)
  }
}
