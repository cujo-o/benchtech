import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { validatePromoCodeServer } from '@/lib/promotions/promoCodes'

export async function POST(request: Request) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json(
      { valid: false, error: 'Sign in to apply a promo code.' },
      { status: 401 }
    )
  }

  try {
    const body = (await request.json()) as {
      code?: string
      subtotal?: number
      deliveryFee?: number
      items?: Array<{ id: string; seller_id: string; price: number; quantity: number }>
    }

    const result = await validatePromoCodeServer({
      code: String(body.code || ''),
      userId: user.id,
      subtotal: Number(body.subtotal || 0),
      deliveryFee: Number(body.deliveryFee || 0),
      items: Array.isArray(body.items) ? body.items : [],
    })

    return NextResponse.json(result, { status: result.valid ? 200 : 400 })
  } catch {
    return NextResponse.json(
      { valid: false, error: 'Could not validate promo code.' },
      { status: 500 }
    )
  }
}
