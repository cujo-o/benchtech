import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getAdminDb } from '@/lib/supabase/admin'

export const dynamic = 'force-dynamic'

const MAX_PUBLIC_BYTES = 8 * 1024 * 1024 // 8MB
const MAX_KYC_BYTES = 10 * 1024 * 1024 // 10MB

const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/heic',
  'image/heif',
  'image/avif',
])

const ALLOWED_KYC_MIMES = new Set([
  ...ALLOWED_IMAGE_MIMES,
  'application/pdf',
])

function sanitizeSegment(raw: string, fallback: string): string {
  const cleaned = String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9/_-]/g, '')
    .replace(/\.\.+/g, '')
    .replace(/^\/+|\/+$/g, '')
    .slice(0, 60)
  return cleaned || fallback
}

function getSafeExtension(fileName: string, mimeType: string): string {
  const rawExt = (fileName.split('.').pop() || '').toLowerCase().replace(/[^a-z0-9]/g, '')
  if (['jpg', 'jpeg', 'png', 'webp', 'gif', 'heic', 'heif', 'avif', 'pdf'].includes(rawExt)) {
    return rawExt === 'jpeg' ? 'jpg' : rawExt
  }
  if (mimeType === 'application/pdf') return 'pdf'
  if (mimeType === 'image/png') return 'png'
  if (mimeType === 'image/webp') return 'webp'
  return 'jpg'
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json(
        { error: 'Please sign in before uploading files.' },
        { status: 401 }
      )
    }

    const formData = await request.formData()
    const file = formData.get('file')
    const rawScope = String(formData.get('scope') || 'public').toLowerCase()
    const scope = rawScope === 'kyc' ? 'kyc' : 'public'
    const folder = sanitizeSegment(
      String(formData.get('folder') || (scope === 'kyc' ? 'verifications' : 'listings')),
      scope === 'kyc' ? 'verifications' : 'listings'
    )
    const fieldKey = sanitizeSegment(String(formData.get('fieldKey') || 'file'), 'file')

    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json(
        { error: 'Please choose a valid file to upload.' },
        { status: 400 }
      )
    }

    const mime = (file.type || '').toLowerCase()
    const maxBytes = scope === 'kyc' ? MAX_KYC_BYTES : MAX_PUBLIC_BYTES
    if (file.size > maxBytes) {
      return NextResponse.json(
        {
          error: `File is too large. Maximum allowed size is ${Math.round(maxBytes / (1024 * 1024))}MB.`,
        },
        { status: 400 }
      )
    }

    // Some mobile Android browsers send empty MIME for HEIC/JPG camera captures; fall back to extension check
    const ext = getSafeExtension(file.name || '', mime)
    const allowedMimes = scope === 'kyc' ? ALLOWED_KYC_MIMES : ALLOWED_IMAGE_MIMES
    const allowedExts =
      scope === 'kyc'
        ? ['jpg', 'jpeg', 'png', 'webp', 'gif', 'heic', 'heif', 'avif', 'pdf']
        : ['jpg', 'jpeg', 'png', 'webp', 'gif', 'heic', 'heif', 'avif']

    if ((mime && !allowedMimes.has(mime)) || (!mime && !allowedExts.includes(ext))) {
      return NextResponse.json(
        {
          error:
            scope === 'kyc'
              ? 'Unsupported file type. Upload a JPG, PNG, WebP, or PDF document.'
              : 'Unsupported image type. Please upload a JPG, PNG, or WebP photo.',
        },
        { status: 400 }
      )
    }

    const adminDb = getAdminDb()
    const buffer = Buffer.from(await file.arrayBuffer())
    const contentType =
      mime || (ext === 'pdf' ? 'application/pdf' : ext === 'png' ? 'image/png' : 'image/jpeg')

    const uniqueSuffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`

    if (scope === 'kyc') {
      const filePath = `${user.id}/${folder}/${fieldKey}-${uniqueSuffix}.${ext}`
      const { error: uploadError } = await adminDb.storage
        .from('vendor-documents')
        .upload(filePath, buffer, {
          contentType,
          upsert: true,
        })

      if (uploadError) {
        return NextResponse.json(
          { error: `Document upload failed: ${uploadError.message}` },
          { status: 500 }
        )
      }

      const secureUrl = `/api/uploads/kyc?path=${encodeURIComponent(filePath)}`
      return NextResponse.json({
        success: true,
        bucket: 'vendor-documents',
        path: filePath,
        url: secureUrl,
      })
    }

    // Public images go to live 'product-media' bucket
    const filePath = `${folder}/${user.id}/${fieldKey}-${uniqueSuffix}.${ext}`
    const { error: uploadError } = await adminDb.storage
      .from('product-media')
      .upload(filePath, buffer, {
        contentType,
        upsert: true,
      })

    if (uploadError) {
      return NextResponse.json(
        { error: `Photo upload failed: ${uploadError.message}` },
        { status: 500 }
      )
    }

    const { data: pubData } = adminDb.storage
      .from('product-media')
      .getPublicUrl(filePath)

    return NextResponse.json({
      success: true,
      bucket: 'product-media',
      path: filePath,
      url: pubData.publicUrl,
    })
  } catch (err: unknown) {
    console.error('Upload API error:', err)
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : 'File upload failed. Please try again.',
      },
      { status: 500 }
    )
  }
}
