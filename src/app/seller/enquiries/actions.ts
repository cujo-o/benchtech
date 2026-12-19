'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getAdminDb } from '@/lib/supabase/admin'

export async function updateEnquiryStatus(enquiryId: string, status: string) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) throw new Error('Unauthorized')

  const { error } = await supabase
    .from('enquiries')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', enquiryId)
    .eq('seller_id', user.id)

  if (error) throw error

  revalidatePath('/seller/enquiries')
  revalidatePath('/seller/dashboard')
}

const ALLOWED_REQUEST_CATEGORIES = new Set([
  'phones',
  'laptops',
  'networking',
  'gaming',
  'monitors',
  'tablets',
  'accessories',
  'components',
  'cameras',
])

export async function updateSellerRequestPreferencesAction(input: {
  enabledCategories: string[]
  includeAllCategories: boolean
}): Promise<{ ok: boolean; error?: string }> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { ok: false, error: 'Please sign in to update request matching preferences.' }
  }

  const cleanCategories = Array.from(
    new Set(
      (input.enabledCategories || [])
        .map((c) => String(c || '').toLowerCase().trim())
        .filter((c) => ALLOWED_REQUEST_CATEGORIES.has(c))
    )
  )

  const adminDb = getAdminDb()
  const now = new Date().toISOString()

  const { error } = await adminDb.from('audit_events').insert({
    actor_id: user.id,
    action: 'seller_request_category_prefs',
    target_type: 'profile',
    target_id: user.id,
    result: input.includeAllCategories ? 'all_categories' : 'custom_categories',
    metadata: {
      enabled_categories: cleanCategories,
      include_all: Boolean(input.includeAllCategories),
      updated_at: now,
    },
  })

  if (error) {
    return { ok: false, error: error.message }
  }

  revalidatePath('/seller/enquiries')
  return { ok: true }
}
