import { NextResponse } from 'next/server'
import crypto from 'crypto'
import {
  settlePaystackTransaction,
  type PaystackTransactionData,
} from '@/lib/payments/settlePaystackTransaction'

function safeVerifySignature(rawBody: string, signature: string, secretKey: string): boolean {
  const expected = crypto
    .createHmac('sha512', secretKey)
    .update(rawBody)
    .digest('hex')

  const expectedBuf = Buffer.from(expected, 'utf8')
  const receivedBuf = Buffer.from(signature, 'utf8')
  if (expectedBuf.length !== receivedBuf.length) return false
  return crypto.timingSafeEqual(expectedBuf, receivedBuf)
}

export async function POST(request: Request) {
  try {
    const rawBody = await request.text()
    const signature = request.headers.get('x-paystack-signature')
    const secretKey = process.env.PAYSTACK_SECRET_KEY

    if (!secretKey || !signature) {
      return NextResponse.json(
        { message: 'Missing secret key or signature' },
        { status: 400 }
      )
    }

    if (!safeVerifySignature(rawBody, signature, secretKey)) {
      return NextResponse.json({ message: 'Invalid signature' }, { status: 401 })
    }

    const event = JSON.parse(rawBody) as {
      event?: string
      data?: PaystackTransactionData
    }

    if (event.event === 'charge.success' && event.data) {
      const result = await settlePaystackTransaction(event.data)
      if (!result.verified) {
        return NextResponse.json(
          { received: true, warning: result.message },
          { status: 200 }
        )
      }
      return NextResponse.json(
        {
          received: true,
          purpose: result.purpose,
          alreadyProcessed: result.alreadyProcessed || false,
        },
        { status: 200 }
      )
    }

    return NextResponse.json({ received: true }, { status: 200 })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Internal error'
    console.error('Paystack webhook processing failed:', error)
    return NextResponse.json({ message }, { status: 500 })
  }
}
