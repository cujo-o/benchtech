import { NextResponse } from 'next/server'

/**
 * Legacy callback route — cleanly forward all params to the canonical /auth/callback handler
 * so OAuth/PKCE, profile creation, role routing, and redirect sanitization happen in one place.
 */
export async function GET(request: Request) {
  const url = new URL(request.url)
  const canonical = new URL('/auth/callback', url.origin)
  url.searchParams.forEach((value, key) => {
    canonical.searchParams.set(key, value)
  })
  return NextResponse.redirect(canonical)
}
