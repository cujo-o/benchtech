import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getAdminDb, isAdminProfile } from '@/lib/supabase/admin'

export const dynamic = 'force-dynamic'

/**
 * Authenticated signed-URL redirector for private KYC / NIN / ownership documents
 * stored in the private `vendor-documents` bucket.
 * Accessible ONLY by the document's owner or a BenchTech Admin.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const rawPath = String(searchParams.get('path') || '').trim()

  if (!rawPath || rawPath.includes('..') || rawPath.startsWith('/')) {
    return NextResponse.json({ error: 'Invalid document path.' }, { status: 400 })
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  }

  const adminDb = getAdminDb()
  const { data: profile } = await adminDb
    .from('profiles')
    .select('role, roles, is_admin')
    .eq('id', user.id)
    .maybeSingle()

  const isAdmin = isAdminProfile(profile as Record<string, unknown> | null)
  const segments = rawPath.split('/')
  const ownerId =
    segments[0] === 'verifications' && segments[1] ? segments[1] : segments[0]

  if (!isAdmin && ownerId !== user.id) {
    return NextResponse.json(
      { error: 'Forbidden: you do not have permission to view this document.' },
      { status: 403 }
    )
  }

  const { data: signed, error } = await adminDb.storage
    .from('vendor-documents')
    .createSignedUrl(rawPath, 300)

  if (!error && signed?.signedUrl) {
    return NextResponse.redirect(signed.signedUrl, { status: 302 })
  }

  // Fallback for any legacy doc stored inside product-media
  const { data: fallbackSigned, error: fbErr } = await adminDb.storage
    .from('product-media')
    .createSignedUrl(rawPath, 300)

  if (!fbErr && fallbackSigned?.signedUrl) {
    return NextResponse.redirect(fallbackSigned.signedUrl, { status: 302 })
  }

  return NextResponse.json(
    { error: 'Document not found or could not be opened.' },
    { status: 404 }
  )
}
