'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Compass, DollarSign, Radar, CheckSquare } from 'lucide-react'

const TABS = [
  { href: '/seller/intelligence', label: 'Overview & Actions', icon: Compass },
  { href: '/seller/intelligence/pricing', label: 'Price Intelligence', icon: DollarSign },
  { href: '/seller/intelligence/demand', label: 'Buyer Demand Radar', icon: Radar },
  { href: '/seller/intelligence/listings', label: 'Listing Optimiser', icon: CheckSquare },
]

export function IntelligenceNav() {
  const pathname = usePathname()

  return (
    <nav
      aria-label="Seller Intelligence Centre sections"
      className="flex items-center gap-2 overflow-x-auto pb-1"
    >
      {TABS.map((tab) => {
        const Icon = tab.icon
        const active = pathname === tab.href
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold shrink-0 transition ${
              active
                ? 'bg-blue-600 text-white shadow-2xs'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{tab.label}</span>
          </Link>
        )
      })}
    </nav>
  )
}
