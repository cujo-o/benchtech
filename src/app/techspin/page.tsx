import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getAdminDb } from '@/lib/supabase/admin'
import { Navbar } from '@/components/Navbar'
import { BuyerSidebar } from '@/components/storefront/BuyerSidebar'
import { TechSpinClient } from './TechSpinClient'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Daily Rewards | BenchTech Abuja',
  description: 'Spin once every 24 hours for redeemable checkout vouchers and free Abuja delivery.',
}

export default async function TechSpinPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/login?next=/techspin')

  const adminDb = getAdminDb()
  const twentyFourHoursAgo = new Date(
    Date.now() - 24 * 60 * 60 * 1000
  ).toISOString()

  const [{ data: recentSpin }, { data: history }] = await Promise.all([
    adminDb
      .from('audit_events')
      .select('created_at')
      .eq('actor_id', user.id)
      .in('action', ['techspin_reward_won', 'techspin_no_win'])
      .gte('created_at', twentyFourHoursAgo)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    adminDb
      .from('audit_events')
      .select('id, metadata, created_at')
      .eq('actor_id', user.id)
      .eq('action', 'techspin_reward_won')
      .order('created_at', { ascending: false })
      .limit(10),
  ])

  const nextEligibleAt = recentSpin
    ? new Date(
        new Date(recentSpin.created_at).getTime() + 24 * 60 * 60 * 1000
      ).toISOString()
    : null

  const recentRewards = (history || []).map((row) => {
    const m = (row.metadata || {}) as Record<string, unknown>
    return {
      id: row.id,
      code: String(m.code || ''),
      label: String(m.label || 'Reward'),
      expiresAt: m.expires_at ? String(m.expires_at) : null,
      createdAt: row.created_at,
    }
  })

  return (
    <div className="min-h-dvh bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      <Navbar />
      <div className="max-w-[1700px] w-full mx-auto flex flex-1">
        <BuyerSidebar />
        <main className="flex-1 min-w-0 p-3.5 sm:p-6 lg:p-8 max-w-4xl mx-auto">
          <TechSpinClient
            initialNextEligibleAt={nextEligibleAt}
            recentRewards={recentRewards}
          />
        </main>
      </div>
    </div>
  )
}
