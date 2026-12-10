import Link from 'next/link'
import { Search, Home, ShoppingBag } from 'lucide-react'
import { Button } from '@/components/ui/button'

export default function NotFoundPage() {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 text-center shadow-xs space-y-5">
        <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center mx-auto">
          <Search className="w-6 h-6" />
        </div>

        <div className="space-y-1.5">
          <p className="text-[11px] font-black uppercase tracking-widest text-blue-600 dark:text-blue-400">
            404 &bull; Page Not Found
          </p>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
            We couldn&apos;t find that page
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            The listing, store, or page you&apos;re looking for may have been moved or sold out.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
          <Link href="/feed" className="w-full sm:w-auto">
            <Button className="w-full sm:w-auto bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl h-10 px-5 gap-1.5 cursor-pointer">
              <Home className="w-3.5 h-3.5" />
              <span>Browse Marketplace</span>
            </Button>
          </Link>
          <Link href="/products" className="w-full sm:w-auto">
            <Button
              variant="outline"
              className="w-full sm:w-auto text-xs font-bold rounded-xl h-10 px-5 border-slate-200 dark:border-slate-700 gap-1.5 cursor-pointer"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>All Products</span>
            </Button>
          </Link>
        </div>
      </div>
    </div>
  )
}
