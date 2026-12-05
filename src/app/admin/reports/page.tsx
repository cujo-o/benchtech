import { redirect } from 'next/navigation'

export default function AdminLegacyReportsRedirect() {
  redirect('/admin/disputes')
}
