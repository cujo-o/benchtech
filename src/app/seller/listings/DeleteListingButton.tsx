'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { deleteSellerListing } from './actions'
import { Button } from '@/components/ui/button'
import { Trash2, Loader2 } from 'lucide-react'

export function DeleteListingButton({
  productId,
  productTitle,
}: {
  productId: string
  productTitle: string
}) {
  const router = useRouter()
  const [confirming, setConfirming] = useState(false)
  const [deleting, setDeleting] = useState(false)

  async function handleConfirmDelete() {
    setDeleting(true)
    await deleteSellerListing(productId)
    setDeleting(false)
    setConfirming(false)
    router.refresh()
  }

  if (confirming) {
    return (
      <div className="inline-flex items-center gap-1.5 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl px-2 py-1">
        <span className="text-[10px] font-bold text-red-700 dark:text-red-300">
          Delete?
        </span>
        <Button
          type="button"
          size="xs"
          disabled={deleting}
          onClick={handleConfirmDelete}
          className="bg-red-600 hover:bg-red-700 text-white text-[10px] h-7 px-2 rounded-lg cursor-pointer"
        >
          {deleting ? <Loader2 className="w-3 h-3 animate-spin" /> : 'Yes'}
        </Button>
        <Button
          type="button"
          size="xs"
          variant="ghost"
          onClick={() => setConfirming(false)}
          className="text-[10px] h-7 px-2 rounded-lg cursor-pointer"
        >
          No
        </Button>
      </div>
    )
  }

  return (
    <Button
      type="button"
      size="sm"
      variant="ghost"
      aria-label={`Delete ${productTitle}`}
      onClick={() => setConfirming(true)}
      className="text-xs font-bold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-xl h-9 px-2.5 cursor-pointer"
    >
      <Trash2 className="w-4 h-4" />
    </Button>
  )
}
