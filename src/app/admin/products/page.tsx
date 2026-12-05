import { redirect } from 'next/navigation'

export default function AdminLegacyProductsRedirect() {
  redirect('/admin/listings')
}
