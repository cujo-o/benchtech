'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getAdminDb } from '@/lib/supabase/admin'

export async function updateSellerListingAction(formData: FormData) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) return { error: 'Unauthorized' }

  const productId = (formData.get('productId') as string) || ''
  const title = ((formData.get('title') as string) || '').trim()
  const brand = ((formData.get('brand') as string) || '').trim()
  const model = ((formData.get('model') as string) || '').trim()
  const category = ((formData.get('category') as string) || 'phones').toLowerCase()
  const condition = (formData.get('condition') as string) || 'uk_used'
  const price = Number(formData.get('price') || 0)
  const originalPrice = Number(formData.get('originalPrice') || 0)
  const promoExpiresAt = ((formData.get('promoExpiresAt') as string) || '').trim()
  const quantity = Math.max(0, Number(formData.get('quantity') ?? 1))
  const description = ((formData.get('description') as string) || '').trim()
  const serialOrImei = ((formData.get('serialOrImei') as string) || '').trim().toUpperCase()
  const storage = ((formData.get('storage') as string) || '').trim()
  const ram = ((formData.get('ram') as string) || '').trim()
  const processor = ((formData.get('processor') as string) || '').trim()
  const gpu = ((formData.get('gpu') as string) || '').trim()
  const display = ((formData.get('display') as string) || '').trim()
  const warranty = ((formData.get('warranty') as string) || '').trim()
  const batteryHealth = ((formData.get('batteryHealth') as string) || '').trim()
  const netDeviceType = ((formData.get('netDeviceType') as string) || '').trim()
  const netStandard = ((formData.get('netStandard') as string) || '').trim()
  const netPorts = ((formData.get('netPorts') as string) || '').trim()
  const netBands = ((formData.get('netBands') as string) || '').trim()

  if (!productId || !title || price <= 0) {
    return { error: 'Title and valid price are required.' }
  }

  const adminDb = getAdminDb()
  const { data: existing } = await adminDb
    .from('products')
    .select('specs, seller_id')
    .eq('id', productId)
    .maybeSingle()

  if (!existing || existing.seller_id !== user.id) {
    return { error: 'Listing not found or unauthorized.' }
  }

  const now = new Date().toISOString()
  const updatedSpecs: Record<string, any> = {
    ...(existing.specs || {}),
    stock_quantity: quantity,
    last_stock_change_at: now,
    last_stock_change_source: 'seller_listing_edit',
  }
  if (description) updatedSpecs.description = description
  if (storage) updatedSpecs.storage = storage
  if (ram) updatedSpecs.ram = ram
  if (processor) updatedSpecs.processor = processor
  if (gpu) updatedSpecs.gpu = gpu
  if (display) updatedSpecs.display = display
  if (warranty) updatedSpecs.warranty = warranty
  if (batteryHealth) updatedSpecs.battery_health = batteryHealth
  if (netDeviceType) updatedSpecs.device_type = netDeviceType
  if (netStandard) updatedSpecs.network_standard = netStandard
  if (netPorts) updatedSpecs.ports = netPorts
  if (netBands) updatedSpecs.coverage_bands = netBands

  // Update or clear promotional reference pricing (validated genuine discount <= 80%)
  if (originalPrice > price) {
    const pct = Math.round(((originalPrice - price) / originalPrice) * 100)
    if (pct >= 1 && pct <= 80) {
      updatedSpecs.original_price = Math.round(originalPrice)
      if (promoExpiresAt) {
        const parsed = new Date(promoExpiresAt)
        if (!Number.isNaN(parsed.getTime()) && parsed.getTime() > Date.now()) {
          updatedSpecs.promo_expires_at = parsed.toISOString()
        }
      } else {
        delete updatedSpecs.promo_expires_at
      }
    }
  } else {
    delete updatedSpecs.original_price
    delete updatedSpecs.promo_expires_at
  }

  if (serialOrImei) {
    updatedSpecs.serial_number = serialOrImei
    updatedSpecs.serial_masked =
      serialOrImei.length > 4
        ? `${'*'.repeat(serialOrImei.length - 4)}${serialOrImei.slice(-4)}`
        : serialOrImei
  }

  const { error } = await adminDb
    .from('products')
    .update({
      title,
      brand,
      model: model || null,
      category,
      condition,
      price,
      specs: updatedSpecs,
      updated_at: now,
    })
    .eq('id', productId)
    .eq('seller_id', user.id)

  if (error) return { error: error.message }

  revalidatePath('/seller/listings')
  revalidatePath('/seller/inventory')
  revalidatePath(`/products/${productId}`)
  revalidatePath('/products')
  revalidatePath('/deals')
  revalidatePath('/feed')

  return { success: true }
}

export async function updateListing(formData: FormData) {
  return updateSellerListingAction(formData)
}