import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { settlePaystackTransaction } from '@/lib/payments/settlePaystackTransaction'

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const reference = (
    searchParams.get('reference') ||
    searchParams.get('trxref') ||
    ''
  ).trim()

  if (!reference) {
    return NextResponse.json(
      { verified: false, message: 'Missing payment reference.' },
      { status: 400 }
    )
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json(
      { verified: false, message: 'Please sign in to verify your payment.' },
      { status: 401 }
    )
  }

  const secretKey = process.env.PAYSTACK_SECRET_KEY
  if (!secretKey) {
    return NextResponse.json(
      { verified: false, message: 'Payment gateway key not configured.' },
      { status: 500 }
    )
  }

  try {
    const paystackRes = await fetch(
      `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
      {
        headers: { Authorization: `Bearer ${secretKey}` },
        cache: 'no-store',
      }
    )
    const paystackData = await paystackRes.json()

    if (!paystackData.status || paystackData.data?.status !== 'success') {
      return NextResponse.json(
        { verified: false, message: 'Transaction not verified by gateway.' },
        { status: 400 }
      )
    }

    const tx = paystackData.data
    const meta = (tx.metadata || {}) as Record<string, unknown>
    const ownerId = String(meta.buyer_id || meta.seller_id || '').trim()

    // Ensure caller owns this payment reference
    if (
      ownerId &&
      ownerId !== user.id &&
      tx.customer?.email?.toLowerCase() !== user.email?.toLowerCase()
    ) {
      return NextResponse.json(
        { verified: false, message: 'Payment reference does not belong to your account.' },
        { status: 403 }
      )
    }

    const result = await settlePaystackTransaction(tx, user.id)
    if (!result.verified) {
      return NextResponse.json(result, { status: 400 })
    }

    return NextResponse.json(result)
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Verification failed.'
    return NextResponse.json(
      { verified: false, message },
      { status: 500 }
    )
  }
}
