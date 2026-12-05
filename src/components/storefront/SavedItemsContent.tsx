'use client'

import { useEffect, useState, useCallback } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { AddToCartButton } from '@/components/cart/AddToCartButton'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Bookmark,
  Trash2,
  Package,
  MapPin,
  Loader2,
  ArrowRight,
} from 'lucide-react'

interface SavedProductRecord {
  id: string
  title: string
  price: number
  brand?: string
  condition?: string
  images?: unknown
  location?: string
  seller_id?: string
  specs?: Record<string, unknown>
}

function getFirstImage(images: unknown): string | null {
  if (Array.isArray(images)) return String(images[0] || '') || null
  if (typeof images === 'string') {
    try {
      const parsed = JSON.parse(images)
      if (Array.isArray(parsed)) return String(parsed[0] || '') || null
    } catch {
      return images.startsWith('http') ? images : null
    }
  }
  return null
}

export function SavedItemsContent() {
  const [items, setItems] = useState<SavedProductRecord[]>([])
  const [loading, setLoading] = useState(true)

  const loadSavedItems = useCallback(async () => {
    try {
      const raw =
        localStorage.getItem('benchtech_saved') ||
        localStorage.getItem('techmart_saved_items')
      if (!raw) {
        setItems([])
        setLoading(false)
        return
      }

      const parsed: unknown = JSON.parse(raw)
      if (!Array.isArray(parsed) || parsed.length === 0) {
        setItems([])
        setLoading(false)
        return
      }

      const ids: string[] = []
      const localMap = new Map<string, SavedProductRecord>()

      for (const entry of parsed) {
        if (typeof entry === 'string' && entry.trim()) {
          ids.push(entry.trim())
        } else if (entry && typeof entry === 'object' && 'id' in entry) {
          const rec = entry as SavedProductRecord
          if (rec.id) {
            ids.push(String(rec.id))
            localMap.set(String(rec.id), {
              ...rec,
              price: Number(rec.price || 0),
            })
          }
        }
      }

      const uniqueIds = Array.from(new Set(ids))
      if (uniqueIds.length === 0) {
        setItems([])
        setLoading(false)
        return
      }

      // Hydrate live prices & published status from Supabase
      const supabase = createClient()
      const { data: liveProducts } = await supabase
        .from('products')
        .select('id, title, price, brand, condition, images, location, seller_id, specs')
        .in('id', uniqueIds)
        .eq('status', 'published')

      const liveMap = new Map(
        (liveProducts || []).map((p) => [String(p.id), p as SavedProductRecord])
      )

      const merged = uniqueIds
        .map((id) => liveMap.get(id) || localMap.get(id))
        .filter((x): x is SavedProductRecord => Boolean(x))

      setItems(merged)
    } catch {
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadSavedItems()
    const sync = () => {
      loadSavedItems()
    }
    window.addEventListener('storage', sync)
    window.addEventListener('savedItemsUpdated', sync)
    return () => {
      window.removeEventListener('storage', sync)
      window.removeEventListener('savedItemsUpdated', sync)
    }
  }, [loadSavedItems])

  function handleRemove(id: string) {
    try {
      const next = items.filter((item) => item.id !== id)
      setItems(next)
      localStorage.setItem('benchtech_saved', JSON.stringify(next))
      window.dispatchEvent(new Event('savedItemsUpdated'))
    } catch {}
  }

  function handleClearAll() {
    try {
      setItems([])
      localStorage.setItem('benchtech_saved', JSON.stringify([]))
      window.dispatchEvent(new Event('savedItemsUpdated'))
    } catch {}
  }

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
              <Bookmark className="w-4 h-4 fill-white" />
            </div>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900 dark:text-white">
              Saved Items
            </h1>
            <Badge className="bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 text-[10px] font-bold">
              {items.length} Saved
            </Badge>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Bookmarked hardware synced with current Abuja catalog pricing.
          </p>
        </div>

        {items.length > 0 && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleClearAll}
            className="text-xs font-bold rounded-xl h-10 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 border-slate-200 dark:border-slate-700 cursor-pointer"
          >
            Clear All
          </Button>
        )}
      </div>

      {loading ? (
        <div className="py-16 flex items-center justify-center gap-2 text-xs text-slate-400">
          <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
          <span>Loading saved items...</span>
        </div>
      ) : items.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-12 text-center space-y-3">
          <Bookmark className="w-9 h-9 text-slate-300 dark:text-slate-600 mx-auto" />
          <h2 className="text-base font-black text-slate-900 dark:text-white">
            No saved gadgets yet
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
            Tap the bookmark icon on any product card to save it here for quick comparison and checkout.
          </p>
          <div className="pt-2">
            <Link href="/products">
              <Button className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl h-10 px-5 gap-1.5 cursor-pointer">
                <span>Browse Catalog</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.map((item) => {
            const img = getFirstImage(item.images)
            return (
              <div
                key={item.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-4 flex flex-col justify-between gap-4 shadow-xs"
              >
                <div className="space-y-3">
                  <div className="relative aspect-[4/3] rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-100 dark:border-slate-800 p-3 flex items-center justify-center overflow-hidden">
                    <Link
                      href={`/products/${item.id}`}
                      className="w-full h-full flex items-center justify-center"
                    >
                      {img ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={img}
                          alt={item.title}
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <Package className="w-8 h-8 text-slate-400" />
                      )}
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleRemove(item.id)}
                      aria-label={`Remove ${item.title} from saved`}
                      className="absolute top-2.5 right-2.5 w-9 h-9 rounded-full bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-red-600 flex items-center justify-center transition cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="space-y-1">
                    <Link
                      href={`/products/${item.id}`}
                      className="text-sm font-black text-slate-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400 line-clamp-2"
                    >
                      {item.title}
                    </Link>
                    <p className="text-lg font-black text-blue-600 dark:text-blue-400">
                      ₦{Number(item.price || 0).toLocaleString()}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="capitalize font-semibold">
                        {item.condition?.replace(/_/g, ' ') || 'Verified'}
                      </span>
                      {item.location && (
                        <>
                          <span>•</span>
                          <span className="inline-flex items-center gap-0.5">
                            <MapPin className="w-3 h-3" />
                            {item.location}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex-1">
                    <AddToCartButton
                      product={{
                        id: item.id,
                        title: item.title,
                        price: Number(item.price || 0),
                        images: img ? [img] : [],
                        seller_id: item.seller_id || '',
                        condition: item.condition,
                        brand: item.brand,
                        specs: item.specs || {},
                      }}
                    />
                  </div>
                  <Link href={`/products/${item.id}`}>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-10 rounded-xl text-xs font-bold border-slate-200 dark:border-slate-700 cursor-pointer"
                    >
                      View
                    </Button>
                  </Link>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
