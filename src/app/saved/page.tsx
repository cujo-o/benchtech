import { Navbar } from '@/components/Navbar'
import { BuyerSidebar } from '@/components/storefront/BuyerSidebar'
import { SavedItemsContent } from '@/components/storefront/SavedItemsContent'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Saved Items | BenchTech Abuja',
  description: 'Review your bookmarked laptops, smartphones, and tech hardware.',
}

export default function SavedItemsPage() {
  return (
    <div className="min-h-dvh bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      <Navbar />
      <div className="max-w-[1700px] w-full mx-auto flex flex-1">
        <BuyerSidebar />
        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto">
          <SavedItemsContent />
        </main>
      </div>
    </div>
  )
}
