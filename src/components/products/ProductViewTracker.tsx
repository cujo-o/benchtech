'use client'

import { useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'

export function ProductViewTracker({ productId }: { productId: string }) {
  useEffect(() => {
    if (!productId) return

    fetch('/api/ads/event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productId, eventType: 'view' }),
      keepalive: true,
    }).catch(() => {})

    try {
      const rawHistory = localStorage.getItem('benchtech_recently_viewed')
      let history: string[] = rawHistory ? JSON.parse(rawHistory) : []
      history = [productId, ...history.filter((id) => id !== productId)].slice(
        0,
        30
      )
      localStorage.setItem('benchtech_recently_viewed', JSON.stringify(history))
      window.dispatchEvent(new Event('recentlyViewedUpdated'))
    } catch {}

    try {
      const sessionKey = `viewed_product_${productId}`
      if (sessionStorage.getItem(sessionKey)) return
      sessionStorage.setItem(sessionKey, 'true')

      const supabase = createClient()
      supabase
        .rpc('increment_product_views', { p_id: productId })
        .then(({ error }) => {
          if (error) {
            console.error('Failed to log product view:', error.message)
          }
        })
    } catch {}
  }, [productId])

  return null
}
