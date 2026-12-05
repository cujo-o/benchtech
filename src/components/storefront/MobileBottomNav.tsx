'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Home, LayoutGrid, SlidersHorizontal, Package, Bookmark } from 'lucide-react'

const HIDDEN_PREFIXES = [
  '/seller',
  '/admin',
  '/delivery',
  '/login',
  '/register',
  '/forgot-password',
  '/checkout',
  '/assistant',
  '/auth',
]

const ITEMS = [
  { href: '/feed', match: ['/feed', '/'], label: 'Home', icon: Home },
  { href: '/products', match: ['/products'], label: 'Catalog', icon: LayoutGrid },
  { href: '/build', match: ['/build'], label: 'Build', icon: SlidersHorizontal },
  { href: '/orders', match: ['/orders'], label: 'Orders', icon: Package },
  { href: '/saved', match: ['/saved'], label: 'Saved', icon: Bookmark },
]

export function MobileBottomNav() {
  const pathname = usePathname()

  if (
    !pathname ||
    HIDDEN_PREFIXES.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
    )
  ) {
    return null
  }

  return (
    <>
      {/* Spacer so content never hides behind fixed mobile nav */}
      <div className="h-[68px] lg:hidden shrink-0" aria-hidden="true" />

      <nav
        aria-label="Mobile quick navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-slate-950/95 backdrop-blur-md border-t border-slate-200/90 dark:border-slate-800 pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-5 h-16 max-w-lg mx-auto px-1">
          {ITEMS.map((item) => {
            const Icon = item.icon
            const active = item.match.some((m) =>
              m === '/' ? pathname === '/' : pathname === m || pathname.startsWith(`${m}/`)
            )

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex flex-col items-center justify-center gap-1 rounded-xl transition ${
                  active
                    ? 'text-blue-600 dark:text-blue-400 font-black'
                    : 'text-slate-500 dark:text-slate-400 font-semibold hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] leading-none">{item.label}</span>
              </Link>
            )
          })}
        </div>
      </nav>
    </>
  )
}
