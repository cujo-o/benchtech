import { cache } from 'react'
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'

/**
 * Request-scoped Supabase server client with per-request `auth.getUser()` deduplication.
 * Prevents Navbar, Layouts, and Pages within the same HTTP request from making
 * 3-4 redundant round-trips to Supabase Auth.
 */
export const createClient = cache(async () => {
  const cookieStore = await cookies()

  const client = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            )
          } catch {
            // Called from Server Components: can be ignored if middleware refreshes sessions
          }
        },
      },
    }
  )

  const rawGetUser = client.auth.getUser.bind(client.auth)
  const rawSignOut = client.auth.signOut.bind(client.auth)
  let cachedUserPromise: ReturnType<typeof rawGetUser> | null = null

  client.auth.getUser = ((jwt?: string) => {
    if (jwt) return rawGetUser(jwt)
    if (!cachedUserPromise) {
      cachedUserPromise = rawGetUser()
    }
    return cachedUserPromise
  }) as typeof client.auth.getUser

  client.auth.signOut = ((options?: Parameters<typeof rawSignOut>[0]) => {
    cachedUserPromise = null
    return rawSignOut(options)
  }) as typeof client.auth.signOut

  return client
})

/**
 * Request-scoped authenticated user lookup (deduplicated across Navbar, Layouts, and Pages).
 */
export const getRequestUser = cache(async () => {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  return user ?? null
})

/**
 * Request-scoped viewer profile lookup (deduplicated across Navbar, Layouts, and Pages).
 */
export const getRequestProfile = cache(async () => {
  const user = await getRequestUser()
  if (!user) return null
  const supabase = await createClient()
  const { data } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle()
  return data ?? null
})
