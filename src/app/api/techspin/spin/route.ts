import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getAdminDb } from '@/lib/supabase/admin'

interface PrizeConfig {
  id: string
  label: string
  prize_type: 'free_delivery' | 'discount' | 'no_win'
  value: number
  weight: number
  code_prefix: string
}

const DEFAULT_PRIZES: PrizeConfig[] = [
  {
    id: 'free-delivery',
    label: 'Free Abuja Courier Delivery',
    prize_type: 'free_delivery',
    value: 2500,
    weight: 20,
    code_prefix: 'SPIN-FREEDEL',
  },
  {
    id: 'off-2000',
    label: '₦2,000 Hardware Discount',
    prize_type: 'discount',
    value: 2000,
    weight: 30,
    code_prefix: 'SPIN-2K',
  },
  {
    id: 'off-5000',
    label: '₦5,000 Tech Voucher',
    prize_type: 'discount',
    value: 5000,
    weight: 10,
    code_prefix: 'SPIN-5K',
  },
  {
    id: 'off-1000',
    label: '₦1,000 Off Any Order',
    prize_type: 'discount',
    value: 1000,
    weight: 30,
    code_prefix: 'SPIN-1K',
  },
  {
    id: 'try-again',
    label: 'Better Luck Tomorrow',
    prize_type: 'no_win',
    value: 0,
    weight: 10,
    code_prefix: '',
  },
]

export async function POST() {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json(
        { error: 'Please sign in to spin Daily Rewards.' },
        { status: 401 }
      )
    }

    const adminDb = getAdminDb()
    const twentyFourHoursAgo = new Date(
      Date.now() - 24 * 60 * 60 * 1000
    ).toISOString()

    // Server-side 24-hour cooldown check
    const { data: recentSpin } = await adminDb
      .from('audit_events')
      .select('id, created_at')
      .eq('actor_id', user.id)
      .in('action', ['techspin_reward_won', 'techspin_no_win'])
      .gte('created_at', twentyFourHoursAgo)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (recentSpin) {
      const nextEligibleAt = new Date(
        new Date(recentSpin.created_at).getTime() + 24 * 60 * 60 * 1000
      ).toISOString()
      return NextResponse.json(
        {
          error: 'You have already used your daily spin. Check back after cooldown.',
          nextEligibleAt,
        },
        { status: 429 }
      )
    }

    // Load live admin-configured prizes if available
    let prizePool: PrizeConfig[] = DEFAULT_PRIZES
    try {
      const { data: dbPrizes } = await adminDb
        .from('techspin_prizes')
        .select('*')
        .eq('is_active', true)

      if (dbPrizes && dbPrizes.length >= 2) {
        prizePool = dbPrizes.map((p) => ({
          id: String(p.id),
          label: String(p.label || p.name || 'Reward'),
          prize_type:
            String(p.prize_type || '').toLowerCase() === 'free_delivery'
              ? 'free_delivery'
              : Number(p.value || p.discount_value || 0) > 0
              ? 'discount'
              : 'no_win',
          value: Number(p.value || p.discount_value || 0),
          weight: Math.max(1, Number(p.weight || p.probability || 10)),
          code_prefix: String(p.code || 'SPIN').toUpperCase().slice(0, 12),
        }))
      }
    } catch {}

    const totalWeight = prizePool.reduce((sum, p) => sum + p.weight, 0)
    let roll = Math.random() * totalWeight
    let selected = prizePool[0]
    let selectedIndex = 0
    for (let i = 0; i < prizePool.length; i++) {
      roll -= prizePool[i].weight
      if (roll <= 0) {
        selected = prizePool[i]
        selectedIndex = i
        break
      }
    }

    const now = new Date()
    const expiresAt = new Date(
      now.getTime() + 7 * 24 * 60 * 60 * 1000
    ).toISOString()

    if (selected.prize_type === 'no_win') {
      await adminDb.from('audit_events').insert({
        actor_id: user.id,
        action: 'techspin_no_win',
        target_type: 'techspin',
        target_id: user.id,
        result: 'no_win',
        metadata: { label: selected.label, spun_at: now.toISOString() },
      })

      return NextResponse.json({
        won: false,
        prizeIndex: selectedIndex,
        label: selected.label,
        code: null,
        expiresAt: null,
      })
    }

    const suffix = Math.random().toString(36).slice(2, 6).toUpperCase()
    const generatedCode = `${selected.code_prefix}-${suffix}`

    await adminDb.from('audit_events').insert({
      actor_id: user.id,
      action: 'techspin_reward_won',
      target_type: 'promo_code',
      target_id: generatedCode,
      result: 'issued',
      metadata: {
        code: generatedCode,
        label: selected.label,
        prize_type: selected.prize_type,
        value: selected.value,
        expires_at: expiresAt,
        spun_at: now.toISOString(),
      },
    })

    return NextResponse.json({
      won: true,
      prizeIndex: selectedIndex,
      label: selected.label,
      prizeType: selected.prize_type,
      value: selected.value,
      code: generatedCode,
      expiresAt,
    })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Spin failed.'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
