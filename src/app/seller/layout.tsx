import { redirect } from 'next/navigation'
import { getRequestUser, getRequestProfile } from '@/lib/supabase/server'
import { SellerSidebar } from '@/components/seller/SellerSidebar'

export const dynamic = 'force-dynamic'

export default async function SellerLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const user = await getRequestUser()

  if (!user) {
    redirect('/login?next=/seller/dashboard')
  }

  const profile = await getRequestProfile()

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col lg:flex-row transition-colors duration-200">
      <SellerSidebar profile={profile} />

      <div className="flex-1 flex flex-col min-w-0">
        <main className="flex-1 p-3 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  )
}