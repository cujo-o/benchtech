'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { quickUpdateProductAction } from '@/app/seller/proActions'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Boxes, Search, Edit2, Check, Loader2 } from 'lucide-react'

interface InventoryItem {
  id: string
  title: string
  brand?: string | null
  category?: string | null
  price: number
  stock_quantity: number
  low_stock_threshold?: number
  status: string
  imageUrl?: string | null
}

export function InventoryManagerClient({ items }: { items: InventoryItem[] }) {
  const router = useRouter()
  const [query, setQuery] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editPrice, setEditPrice] = useState(0)
  const [editStock, setEditStock] = useState(0)
  const [editThreshold, setEditThreshold] = useState(2)
  const [editStatus, setEditStatus] = useState<'published' | 'draft' | 'hidden'>('published')
  const [savingId, setSavingId] = useState<string | null>(null)
  const [msg, setMsg] = useState<string | null>(null)

  const q = query.trim().toLowerCase()
  const filtered = items.filter(
    (item) =>
      !q ||
      item.title.toLowerCase().includes(q) ||
      (item.brand || '').toLowerCase().includes(q) ||
      (item.category || '').toLowerCase().includes(q)
  )

  function startEdit(item: InventoryItem) {
    setEditingId(item.id)
    setEditPrice(item.price)
    setEditStock(item.stock_quantity)
    setEditThreshold(item.low_stock_threshold ?? 2)
    setEditStatus(
      item.status === 'hidden' || item.status === 'draft' ? item.status : 'published'
    )
    setMsg(null)
  }

  async function saveQuickEdit(productId: string) {
    setSavingId(productId)
    setMsg(null)
    const res = await quickUpdateProductAction({
      productId,
      price: editPrice,
      stockQuantity: editStock,
      lowStockThreshold: editThreshold,
      status: editStatus,
    })
    setSavingId(null)
    if (res.error) {
      setMsg(`Error: ${res.error}`)
      return
    }
    setEditingId(null)
    setMsg('Stock and price updated.')
    router.refresh()
  }

  return (
    <Card className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-2xs space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search inventory by device title, brand, or category..."
            className="w-full h-10 pl-9 pr-3 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-blue-600"
          />
        </div>
        {msg && (
          <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
            {msg}
          </span>
        )}
      </div>

      <div className="overflow-x-auto pt-1">
        <table className="w-full text-left text-xs min-w-[640px]">
          <thead>
            <tr className="border-b border-slate-100 dark:border-slate-800 text-slate-400 font-bold uppercase text-[10px] tracking-wider">
              <th className="pb-3">Product</th>
              <th className="pb-3">Category</th>
              <th className="pb-3">Stock Units</th>
              <th className="pb-3">Status</th>
              <th className="pb-3">Outright Price</th>
              <th className="pb-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.length > 0 ? (
              filtered.map((item) => {
                const threshold = item.low_stock_threshold ?? 2
                const isLow = item.stock_quantity <= threshold && item.stock_quantity > 0
                const isOut = item.stock_quantity <= 0 || item.status === 'sold'
                const isEditing = editingId === item.id

                return (
                  <tr
                    key={item.id}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition"
                  >
                    <td className="py-3.5 pr-3 flex items-center gap-3">
                      <div className="w-10 h-10 bg-slate-50 dark:bg-slate-800 rounded-xl overflow-hidden shrink-0 border border-slate-100 dark:border-slate-700 p-1 flex items-center justify-center">
                        {item.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={item.imageUrl}
                            alt={item.title}
                            className="max-h-full object-contain"
                          />
                        ) : (
                          <Boxes className="w-4 h-4 text-slate-300" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 dark:text-white line-clamp-1">
                          {item.title}
                        </p>
                        <p className="text-[10px] text-slate-400 uppercase">
                          {item.brand || 'Device'}
                        </p>
                      </div>
                    </td>
                    <td className="py-3.5 capitalize font-medium text-slate-600 dark:text-slate-300">
                      {item.category || 'Hardware'}
                    </td>
                    <td className="py-3.5 font-bold text-slate-900 dark:text-white">
                      {isEditing ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            min={0}
                            value={editStock}
                            onChange={(e) => setEditStock(Number(e.target.value))}
                            title="Available Stock"
                            className="w-16 h-8 px-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-blue-400 font-bold"
                          />
                          <input
                            type="number"
                            min={1}
                            max={50}
                            value={editThreshold}
                            onChange={(e) => setEditThreshold(Number(e.target.value))}
                            title="Low-Stock Alert Threshold"
                            className="w-14 h-8 px-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-amber-400 text-[11px] font-semibold"
                          />
                        </div>
                      ) : (
                        <div>
                          <span>
                            {item.stock_quantity} unit{item.stock_quantity === 1 ? '' : 's'}
                          </span>
                          <span className="block text-[10px] font-normal text-slate-400">
                            Alert &le; {threshold}
                          </span>
                        </div>
                      )}
                    </td>
                    <td className="py-3.5">
                      {isEditing ? (
                        <select
                          value={editStatus}
                          onChange={(e) =>
                            setEditStatus(
                              e.target.value as 'published' | 'draft' | 'hidden'
                            )
                          }
                          className="h-8 px-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700"
                        >
                          <option value="published">Published</option>
                          <option value="hidden">Hidden</option>
                          <option value="draft">Draft</option>
                        </select>
                      ) : isOut ? (
                        <Badge className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-none text-[10px]">
                          Out of Stock
                        </Badge>
                      ) : isLow ? (
                        <Badge className="bg-amber-50 dark:bg-amber-950 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800 text-[10px]">
                          Low Stock
                        </Badge>
                      ) : (
                        <Badge className="bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border-none text-[10px]">
                          In Stock
                        </Badge>
                      )}
                    </td>
                    <td className="py-3.5 font-black text-slate-900 dark:text-white">
                      {isEditing ? (
                        <input
                          type="number"
                          min={100}
                          value={editPrice}
                          onChange={(e) => setEditPrice(Number(e.target.value))}
                          className="w-28 h-8 px-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-blue-400 font-bold"
                        />
                      ) : (
                        `₦${item.price.toLocaleString()}`
                      )}
                    </td>
                    <td className="py-3.5 text-right space-x-1.5 whitespace-nowrap">
                      {isEditing ? (
                        <>
                          <Button
                            type="button"
                            size="xs"
                            disabled={savingId === item.id}
                            onClick={() => saveQuickEdit(item.id)}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg cursor-pointer"
                          >
                            {savingId === item.id ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Check className="w-3 h-3 mr-1" />
                            )}
                            Save
                          </Button>
                          <Button
                            type="button"
                            size="xs"
                            variant="ghost"
                            onClick={() => setEditingId(null)}
                            className="rounded-lg cursor-pointer"
                          >
                            Cancel
                          </Button>
                        </>
                      ) : (
                        <>
                          <Button
                            type="button"
                            variant="outline"
                            size="xs"
                            onClick={() => startEdit(item)}
                            className="h-8 rounded-lg cursor-pointer"
                          >
                            Quick Edit
                          </Button>
                          <Link
                            href={`/seller/listings/${item.id}/edit`}
                            className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg text-slate-500 hover:text-blue-600 dark:hover:text-blue-400 font-bold"
                          >
                            <Edit2 className="w-3.5 h-3.5" /> Full
                          </Link>
                        </>
                      )}
                    </td>
                  </tr>
                )
              })
            ) : (
              <tr>
                <td colSpan={6} className="py-8 text-center text-slate-400">
                  No matching inventory items found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </Card>
  )
}
