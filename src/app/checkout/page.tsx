import { createClient } from '@/lib/supabase/server'
import { getAdminDb } from '@/lib/supabase/admin'
import { getPlatformPolicyConfig } from '@/lib/platformSettings'
import { Navbar } from '@/components/Navbar'
import { CheckoutClient } from './CheckoutClient'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Checkout | BenchTech Abuja',
  description: 'Complete your protected hardware order on BenchTech Abuja.',
}

export default async function CheckoutPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  const policy = await getPlatformPolicyConfig()

  let profile: Record<string, unknown> | null = null
  let hasActiveTechPass = false

  if (user) {
    const adminDb = getAdminDb()
    const [{ data: prof }, { data: tpEvent }] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
      adminDb
        .from('audit_events')
        .select('metadata')
        .eq('actor_id', user.id)
        .eq('action', 'buyer_techpass_activated')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ])
    profile = prof as Record<string, unknown> | null
    const tpMeta = (tpEvent?.metadata || {}) as Record<string, unknown>
    hasActiveTechPass = Boolean(
      tpMeta.expires_at && new Date(String(tpMeta.expires_at)) > new Date()
    )
  }

  const initialUser = {
    id: user?.id || null,
    email: user?.email || '',
    fullName: String(profile?.full_name || profile?.business_name || ''),
    phone: String(profile?.phone || ''),
    district: String(profile?.district || 'Wuse 2'),
    streetAddress: String(profile?.street_address || profile?.address || ''),
  }

  return (
    <div className="min-h-dvh bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      <Navbar />
      <CheckoutClient
        initialUser={initialUser}
        deliveryFeePolicy={policy.deliveryFeeNaira}
        protectionDays={policy.buyerProtectionDays}
        hasActiveTechPass={hasActiveTechPass}
      />
    </div>
  )
}
