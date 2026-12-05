import { redirect } from 'next/navigation'

export const dynamic = 'force-dynamic'

export default function AdminTechSpinRedirectPage() {
  redirect('/admin/advertising')
}
