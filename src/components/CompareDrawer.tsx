'use client'

import Link from 'next/link'
import { useCompareStore } from '@/lib/store/useCompareStore'
import { Button } from '@/components/ui/button'
import { Scale, X } from 'lucide-react'

export function CompareDrawer() {
  const { items, removeItem, clearCompare } = useCompareStore()

  if (items.length === 0) return null

  const compareUrl = `/compare?ids=${items.map((i) => i.id).join(',')}`

  return (
    <div className="fixed bottom-20 lg:bottom-4 left-1/2 -translate-x-1/2 z-40 bg-slate-900/95 backdrop-blur-md text-white px-3.5 sm:px-5 py-3 rounded-2xl shadow-2xl border border-slate-700 flex items-center gap-3 max-w-xl w-[calc(100%-1.5rem)]">
      <div className="flex items-center gap-1.5 shrink-0">
        <Scale className="w-4 h-4 text-blue-400" />
        <span className="text-xs font-bold whitespace-nowrap">{items.length}/4</span>
      </div>

      <div className="flex-1 flex gap-1.5 overflow-x-auto py-0.5 min-w-0">
        {items.map((item) => (
          <div
            key={item.id}
            className="flex items-center gap-1.5 bg-slate-800 px-2.5 py-1 rounded-lg text-xs shrink-0 border border-slate-700"
          >
            <span className="truncate max-w-[90px]">{item.title}</span>
            <button
              type="button"
              onClick={() => removeItem(item.id)}
              aria-label={`Remove ${item.title}`}
              className="hover:text-red-400 transition p-0.5 cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        ))}
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={clearCompare}
          className="text-[11px] text-slate-400 hover:text-white underline cursor-pointer"
        >
          Clear
        </button>
        <Link href={compareUrl}>
          <Button size="sm" className="bg-blue-600 hover:bg-blue-500 text-xs font-bold rounded-xl h-9 px-3 cursor-pointer">
            Compare
          </Button>
        </Link>
      </div>
    </div>
  )
}
