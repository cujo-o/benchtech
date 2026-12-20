import { redirect } from 'next/navigation'
import { getRequestUser, getRequestProfile } from '@/lib/supabase/server'
import { isAdminProfile } from '@/lib/supabase/admin'
import { getAdminSidebarCounts } from '@/lib/admin/sidebarCounts'
import { AdminSidebar } from '@/components/admin/AdminSidebar'

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const user = await getRequestUser()

  if (!user) {
    redirect('/login?next=/admin')
  }

  const [viewerProfile, counts] = await Promise.all([
    getRequestProfile(),
    getAdminSidebarCounts(),
  ])

  if (!isAdminProfile(viewerProfile)) {
    redirect('/feed')
  }

  return (
    <div className="min-h-dvh bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col lg:flex-row">
      <AdminSidebar counts={counts} />
      <div className="flex-1 min-w-0 flex flex-col">
        <main className="flex-1 p-3 sm:p-6 lg:p-8 max-w-[1600px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  )
}
