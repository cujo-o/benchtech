import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import {
  hasCompletedSellerOnboarding,
  isAdminProfile,
  isDelivererProfile,
  sanitizeRedirectPath,
} from '@/lib/supabase/admin'

const PROTECTED_BUYER_PREFIXES = [
  '/feed',
  '/build',
  '/compare',
  '/checkout',
  '/orders',
  '/saved',
  '/wallet',
  '/price-alerts',
  '/recently-viewed',
  '/assistant',
  '/techspin',
  '/subscription',
  '/referrals',
  '/requests',
  '/settings',
]

export async function updateSession(request: NextRequest) {
  const pathname = request.nextUrl.pathname

  // Bypass auth callbacks and API endpoints from middleware profile queries
  if (
    pathname.startsWith('/auth/callback') ||
    pathname.startsWith('/auth/confirm') ||
    pathname.startsWith('/api/')
  ) {
    return NextResponse.next({ request })
  }

  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          )
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (
    pathname.startsWith('/reset-password') ||
    pathname.startsWith('/forgot-password')
  ) {
    return supabaseResponse
  }

  const isProtectedBuyerRoute = PROTECTED_BUYER_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  )
  const isAdminRoute = pathname === '/admin' || pathname.startsWith('/admin/')
  const isDeliveryRoute =
    pathname === '/delivery' || pathname.startsWith('/delivery/')
  const isSellerRoute =
    pathname === '/seller' || pathname.startsWith('/seller/')
  const isAuthPage =
    pathname === '/login' ||
    pathname === '/register' ||
    pathname === '/verify-email'

  const isAnyProtectedRoute =
    isProtectedBuyerRoute || isSellerRoute || isAdminRoute || isDeliveryRoute

  if (!user && isAnyProtectedRoute) {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    url.search = ''
    url.searchParams.set('next', sanitizeRedirectPath(pathname, '/feed'))
    return NextResponse.redirect(url)
  }

  if (user) {
    if (!user.email_confirmed_at) {
      if (isAnyProtectedRoute) {
        const url = request.nextUrl.clone()
        url.pathname = '/verify-email'
        url.search = ''
        if (user.email) url.searchParams.set('email', user.email)
        return NextResponse.redirect(url)
      }
      return supabaseResponse
    }

    // Only query `profiles` when the route actually requires role/onboarding routing!
    const needsRoleCheck =
      isAdminRoute || isDeliveryRoute || isSellerRoute || isAuthPage

    if (!needsRoleCheck) {
      return supabaseResponse
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select(
        'role, roles, is_admin, is_delivery, verification_state, tech_trust_status'
      )
      .eq('id', user.id)
      .maybeSingle()

    const isAdmin = isAdminProfile(profile)
    const isDeliverer = isDelivererProfile(profile)
    const onboardedSeller = hasCompletedSellerOnboarding(profile)

    if (isAdminRoute && !isAdmin) {
      const url = request.nextUrl.clone()
      url.pathname = '/feed'
      url.search = ''
      return NextResponse.redirect(url)
    }

    if (isDeliveryRoute && !isDeliverer) {
      const url = request.nextUrl.clone()
      url.pathname = '/feed'
      url.search = ''
      return NextResponse.redirect(url)
    }

    if (pathname.startsWith('/seller/verify')) {
      const url = request.nextUrl.clone()
      url.pathname = '/seller/onboarding'
      url.search = ''
      return NextResponse.redirect(url)
    }

    if (
      isSellerRoute &&
      !pathname.startsWith('/seller/onboarding') &&
      !onboardedSeller
    ) {
      const url = request.nextUrl.clone()
      url.pathname = '/seller/onboarding'
      url.search = ''
      return NextResponse.redirect(url)
    }

    if (isAuthPage) {
      const rawNext =
        request.nextUrl.searchParams.get('next') ||
        request.nextUrl.searchParams.get('redirect')
      const safeNext = rawNext ? sanitizeRedirectPath(rawNext, '') : ''
      const roleParam = request.nextUrl.searchParams.get('role')

      const url = request.nextUrl.clone()
      url.search = ''

      if (roleParam === 'seller') {
        url.pathname = onboardedSeller
          ? '/seller/dashboard'
          : '/seller/onboarding'
      } else if (safeNext) {
        return NextResponse.redirect(new URL(safeNext, request.url))
      } else if (isAdmin) {
        url.pathname = '/admin'
      } else if (profile?.role === 'delivery') {
        url.pathname = '/delivery'
      } else if (onboardedSeller) {
        url.pathname = '/seller/dashboard'
      } else {
        url.pathname = '/feed'
      }
      return NextResponse.redirect(url)
    }
  }

  return supabaseResponse
}
