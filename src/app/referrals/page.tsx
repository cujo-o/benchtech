import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getAdminDb } from '@/lib/supabase/admin'
import { Navbar } from '@/components/Navbar'
import { BuyerSidebar } from '@/components/storefront/BuyerSidebar'
import { ReferralsClient } from './ReferralsClient'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Referral Program | BenchTech Abuja',
  description: 'Invite buyers and tech dealers in Abuja to BenchTech.',
}

export default async function ReferralsPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/login?next=/referrals')

  const referralCode = `BT-${user.id.replace(/-/g, '').slice(0, 6).toUpperCase()}`
  const adminDb = getAdminDb()

  const { data: referralEvents } = await adminDb
    .from('audit_events')
    .select('id, metadata, created_at')
    .eq('action', 'referral_signup_attributed')
    .eq('target_id', referralCode)
    .order('created_at', { ascending: false })
    .limit(50)

  const referrals = (referralEvents || []).map((ev) => {
    const meta = (ev.metadata || {}) as Record<string, unknown>
    return {
      id: ev.id,
      refereeLabel: String(meta.referee_name || 'Verified Member'),
      status: String(meta.status || 'signed_up'),
      createdAt: ev.created_at,
    }
  })

  return (
    <div className="min-h-dvh bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      <Navbar />
      <div className="max-w-[1700px] w-full mx-auto flex flex-1">
        <BuyerSidebar />
        <main className="flex-1 min-w-0 p-3.5 sm:p-6 lg:p-8 max-w-4xl mx-auto">
          <ReferralsClient
            referralCode={referralCode}
            referrals={referrals}
          />
        </main>
      </div>
    </div>
  )
}
