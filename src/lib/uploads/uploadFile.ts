export interface UploadFileResult {
  url: string
  path: string
  bucket: string
}

/**
 * Uploads an image or KYC document through BenchTech's authenticated `/api/uploads`
 * endpoint so uploads target live verified buckets (`product-media` for public
 * photos and private `vendor-documents` for NIN/ID/KYC documents).
 */
export async function uploadPlatformFile(params: {
  file: File
  scope: 'public' | 'kyc'
  folder: string
  fieldKey?: string
}): Promise<UploadFileResult> {
  const formData = new FormData()
  formData.append('file', params.file)
  formData.append('scope', params.scope)
  formData.append('folder', params.folder)
  if (params.fieldKey) {
    formData.append('fieldKey', params.fieldKey)
  }

  const res = await fetch('/api/uploads', {
    method: 'POST',
    body: formData,
  })

  const data = (await res.json().catch(() => ({}))) as {
    url?: string
    path?: string
    bucket?: string
    error?: string
  }

  if (!res.ok || !data.url) {
    throw new Error(data.error || 'File upload failed. Please try another file.')
  }

  return {
    url: data.url,
    path: data.path || '',
    bucket: data.bucket || '',
  }
}
