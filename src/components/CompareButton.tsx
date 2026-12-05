'use client'

import { useCompareStore, ProductItem } from '@/lib/store/useCompareStore'
import { Button } from '@/components/ui/button'
import { Scale, Check } from 'lucide-react'

export function CompareButton({ product }: { product: ProductItem }) {
  const { items, addItem, removeItem } = useCompareStore()
  const isCompared = items.some((i) => i.id === product.id)

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={() => (isCompared ? removeItem(product.id) : addItem(product))}
      className={`gap-1.5 text-xs h-10 rounded-xl font-bold cursor-pointer ${
        isCompared
          ? 'border-blue-600 text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60'
          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
      }`}
    >
      {isCompared ? <Check className="w-3.5 h-3.5 shrink-0" /> : <Scale className="w-3.5 h-3.5 shrink-0" />}
      <span className="truncate">{isCompared ? 'In Compare' : 'Compare'}</span>
    </Button>
  )
}
