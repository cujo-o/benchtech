'use server'

import { createClient } from '@/lib/supabase/server'
import { getAdminDb } from '@/lib/supabase/admin'
import {
  checkListingPublishingEligibility,
  settleListingPublishingFee,
} from '@/lib/seller/listingBilling'
import { revalidatePath } from 'next/cache'

export async function createListing(formData: FormData) {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { error: 'You must be logged in as an active seller to post gadgets.' }
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('max_images_per_listing')
    .eq('id', user.id)
    .maybeSingle()

  const maxImages = Number(profile?.max_images_per_listing || 10)
  const images = formData.getAll('images') as string[]
  if (images.length > maxImages) {
    return {
      error: `Your current plan allows a maximum of ${maxImages} images per gadget. Please remove ${images.length - maxImages} image(s).`,
    }
  }

  const title = String(formData.get('title') || '').trim()
  const price = Number(formData.get('price') || 0)
  const category = String(formData.get('category') || '').trim()
  const condition = String(formData.get('condition') || 'uk_used')
  const description = String(formData.get('description') || '').trim()
  const location = String(formData.get('location') || 'Abuja')

  if (!title || !price || !category) {
    return { error: 'Please provide all required product details (title, price, category).' }
  }

  const eligibility = await checkListingPublishingEligibility(user.id, 1)
  if (!eligibility.ok) {
    return {
      error: eligibility.error || 'Insufficient Seller Wallet balance to publish an extra listing.',
      requiresWalletTopUp: eligibility.requiresWalletTopUp,
    }
  }

  const adminDb = getAdminDb()
  const { data: inserted, error } = await adminDb
    .from('products')
    .insert({
      seller_id: user.id,
      title,
      price,
      category,
      condition,
      specs: {
        description,
        stock_quantity: 1,
      },
      location,
      images,
      status: 'published',
    })
    .select('id')
    .single()

  if (error || !inserted) {
    return { error: error?.message || 'Failed to publish listing.' }
  }

  const billing = await settleListingPublishingFee({
    sellerId: user.id,
    listingCount: 1,
    productIdOrBatchRef: inserted.id,
    description: `Published listing: ${title}`,
  })

  if (!billing.ok) {
    await adminDb.from('products').delete().eq('id', inserted.id).eq('seller_id', user.id)
    return {
      error: billing.error || 'Unable to settle listing fee.',
      requiresWalletTopUp: billing.requiresWalletTopUp,
    }
  }

  revalidatePath('/seller/listings')
  revalidatePath('/seller/dashboard')
  revalidatePath('/seller/wallet')
  revalidatePath('/products')

  return { success: true, id: inserted.id, chargedNaira: billing.chargedNaira }
}
