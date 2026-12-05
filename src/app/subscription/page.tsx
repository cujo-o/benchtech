import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getAdminDb } from '@/lib/supabase/admin'
import { settlePaystackTransaction } from '@/lib/payments/settlePaystackTransaction'
import { Navbar } from '@/components/Navbar'
import { BuyerSidebar } from '@/components/storefront/BuyerSidebar'
import { TechPassClient } from './TechPassClient'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'TechPass Membership | BenchTech Abuja',
  description: 'Free Abuja courier delivery and priority hardware verification for frequent buyers.',
}

export default async function BuyerSubscriptionPage({
  searchParams,
}: {
  searchParams: Promise<{ reference?: string; trxref?: string }>
}) {
  const params = await searchParams
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/login?next=/subscription')

  const reference = (params?.reference || params?.trxref || '').trim()
  let justActivated = false

  if (reference && process.env.PAYSTACK_SECRET_KEY) {
    try {
      const res = await fetch(
        `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
        {
          headers: { Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}` },
          cache: 'no-store',
        }
      )
      const data = await res.json()
      if (data.status && data.data?.status === 'success') {
        const meta = (data.data.metadata || {}) as Record<string, unknown>
        if (
          meta.purpose === 'techpass_buyer' &&
          String(meta.buyer_id || '') === user.id
        ) {
          const settled = await settlePaystackTransaction(data.data, user.id)
          if (settled.verified) justActivated = true
        }
      }
    } catch {}
  }

  const adminDb = getAdminDb()
  const { data: latestTechPass } = await adminDb
    .from('audit_events')
    .select('metadata, created_at')
    .eq('actor_id', user.id)
    .eq('action', 'buyer_techpass_activated')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  const tpMeta = (latestTechPass?.metadata || {}) as Record<string, unknown>
  const expiresAt = tpMeta.expires_at ? String(tpMeta.expires_at) : null
  const isActive = Boolean(expiresAt && new Date(expiresAt) > new Date())

  return (
    <div className="min-h-dvh bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      <Navbar />
      <div className="max-w-[1700px] w-full mx-auto flex flex-1">
        <BuyerSidebar />
        <main className="flex-1 min-w-0 p-3.5 sm:p-6 lg:p-8 max-w-4xl mx-auto">
          <TechPassClient
            userEmail={user.email || ''}
            isActive={isActive}
            expiresAt={expiresAt}
            justActivated={justActivated}
          />
        </main>
      </div>
    </div>
  )
}
