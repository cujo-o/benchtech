import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export interface ProductItem {
  id: string
  title: string
  brand: string
  model: string
  price: number
  condition: string
  category: string
  images: string[]
  specs: Record<string, string>
}

interface CompareState {
  items: ProductItem[]
  limitMessage: string | null
  addItem: (product: ProductItem) => void
  removeItem: (id: string) => void
  clearCompare: () => void
  dismissLimitMessage: () => void
}

export const useCompareStore = create<CompareState>()(
  persist(
    (set, get) => ({
      items: [],
      limitMessage: null,
      addItem: (product) => {
        const current = get().items
        if (current.some((i) => i.id === product.id)) return
        if (current.length >= 4) {
          set({
            limitMessage: 'You can compare up to 4 devices at a time.',
          })
          return
        }
        set({ items: [...current, product], limitMessage: null })
      },
      removeItem: (id) => {
        set({
          items: get().items.filter((i) => i.id !== id),
          limitMessage: null,
        })
      },
      clearCompare: () => set({ items: [], limitMessage: null }),
      dismissLimitMessage: () => set({ limitMessage: null }),
    }),
    {
      name: 'techmart-compare-storage',
      partialize: (state) => ({ items: state.items }),
    }
  )
)
