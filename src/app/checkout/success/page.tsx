import { Navbar } from '@/components/Navbar'
import { CheckoutSuccessClient } from './CheckoutSuccessClient'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Payment Verification | BenchTech Abuja',
}

export default async function CheckoutSuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ reference?: string; trxref?: string }>
}) {
  const params = await searchParams
  const reference = (params.reference || params.trxref || '').trim()

  return (
    <div className="min-h-dvh bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      <Navbar />
      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <CheckoutSuccessClient reference={reference} />
      </main>
    </div>
  )
}
