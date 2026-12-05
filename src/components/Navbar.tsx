import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { signOut } from '@/app/(auth)/actions'
import { MobileSidebarDrawer } from '@/components/storefront/MobileSidebarDrawer'
import { CartDrawer } from '@/components/cart/CartDrawer'
import { Button } from '@/components/ui/button'
import { BenchTechLogo } from '@/components/BenchTechLogo'
import {
  Search,
  Store,
  LogOut,
  ShieldAlert,
  Truck,
} from 'lucide-react'

export async function Navbar() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  let profile: any = null
  if (user) {
    const { data } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle()
    profile = data
  }

  const userRoles: string[] = Array.isArray(profile?.roles)
    ? profile.roles
    : profile?.role
    ? [profile.role]
    : ['buyer']

  const isAdmin =
    userRoles.includes('admin') ||
    profile?.role === 'admin' ||
    profile?.is_admin === true
  const isDeliverer =
    userRoles.includes('delivery') ||
    profile?.role === 'delivery' ||
    profile?.is_delivery === true ||
    isAdmin
  const isSeller =
    Boolean(profile?.business_name) ||
    userRoles.includes('seller') ||
    profile?.role === 'seller' ||
    isAdmin
  const sellerDestination = isSeller ? '/seller/dashboard' : '/seller/onboarding'

  return (
    <header className="sticky top-0 z-40 w-full bg-white/95 dark:bg-slate-950/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800 transition-colors">
      <div className="w-full px-3 sm:px-5 lg:px-6 h-16 lg:h-[68px] flex items-center justify-between gap-2 sm:gap-4">
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <MobileSidebarDrawer profile={profile} />

          <Link
            href={user ? '/feed' : '/'}
            className="flex items-center gap-2.5 group"
          >
            <BenchTechLogo />
            <div className="hidden min-[480px]:block">
              <span className="font-black text-base sm:text-lg lg:text-xl text-slate-900 dark:text-slate-100 tracking-tight leading-none block group-hover:text-blue-600 dark:group-hover:text-blue-400 transition">
                BenchTech
              </span>
              <span className="text-[9px] lg:text-[11px] text-slate-400 dark:text-slate-500 font-semibold tracking-wider hidden sm:block mt-0.5">
                Buy Smart. Sell Easy.
              </span>
            </div>
          </Link>
        </div>

        <form
          action="/products"
          method="GET"
          className="hidden sm:flex flex-1 min-w-0 max-w-xl lg:max-w-2xl mx-2 items-center relative"
        >
          <input
            type="text"
            name="q"
            placeholder="Search gadgets in Abuja..."
            className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 pl-3.5 lg:pl-4 pr-10 py-2 lg:py-2.5 text-xs lg:text-sm rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-slate-800 transition font-medium text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
          />
          <button
            type="submit"
            aria-label="Search"
            className="absolute right-1.5 bg-blue-600 hover:bg-blue-700 text-white p-1.5 lg:p-2 rounded-lg transition shrink-0 shadow-2xs cursor-pointer"
          >
            <Search className="w-3.5 h-3.5 lg:w-4 lg:h-4" />
          </button>
        </form>

        <div className="flex items-center gap-1.5 sm:gap-2 lg:gap-2.5 shrink-0">
          {user ? (
            <>
              <div className="shrink-0">
                <CartDrawer />
              </div>

              <div className="flex items-center gap-1.5 sm:gap-2 pl-1.5 sm:pl-2.5 border-l border-slate-200 dark:border-slate-800">
                {isAdmin && (
                  <Link href="/admin" className="hidden sm:block">
                    <Button
                      size="sm"
                      className="bg-slate-900 hover:bg-black text-white dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-100 dark:border dark:border-slate-700 text-xs lg:text-[13px] h-8 lg:h-9 px-2.5 lg:px-3.5 gap-1.5 font-bold shadow-2xs rounded-xl transition cursor-pointer"
                    >
                      <ShieldAlert className="w-3.5 h-3.5 lg:w-4 lg:h-4 text-red-500 dark:text-red-400" />
                      <span>Admin</span>
                    </Button>
                  </Link>
                )}

                {isDeliverer && (
                  <Link href="/delivery" className="hidden sm:block">
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-xs lg:text-[13px] h-9 px-2.5 lg:px-3.5 gap-1.5 border-sky-200 dark:border-sky-800/80 text-sky-600 dark:text-sky-400 bg-white dark:bg-slate-900 hover:bg-sky-50 dark:hover:bg-sky-950/40 font-bold rounded-xl shadow-2xs transition cursor-pointer"
                      title="Delivery Hub"
                    >
                      <Truck className="w-3.5 h-3.5 lg:w-4 lg:h-4" />
                      <span className="hidden md:inline">Delivery Hub</span>
                    </Button>
                  </Link>
                )}

                <Link href={sellerDestination} className="hidden min-[420px]:block">
                  <Button
                    size="sm"
                    variant="outline"
                    className="text-xs lg:text-[13px] h-9 px-2.5 lg:px-3.5 gap-1.5 border-blue-200 dark:border-blue-800/80 text-blue-600 dark:text-blue-400 bg-white dark:bg-slate-900 hover:bg-blue-50 dark:hover:bg-blue-950/40 font-bold rounded-xl shadow-2xs transition cursor-pointer"
                    title={isSeller ? 'Seller Hub' : 'Become a Seller'}
                  >
                    <Store className="w-3.5 h-3.5 lg:w-4 lg:h-4" />
                    <span className="hidden md:inline">
                      {isSeller ? 'Seller Hub' : 'Become Seller'}
                    </span>
                  </Button>
                </Link>

                <form action={signOut}>
                  <button
                    type="submit"
                    title="Sign Out"
                    aria-label="Sign Out"
                    className="p-2 text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-xl transition cursor-pointer"
                  >
                    <LogOut className="w-4 h-4 lg:w-[18px] lg:h-[18px]" />
                  </button>
                </form>
              </div>
            </>
          ) : (
            <div className="flex items-center gap-1.5">
              <Link href="/login">
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-xs lg:text-sm h-8 lg:h-9 px-2.5 sm:px-3.5 rounded-xl font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                >
                  Sign In
                </Button>
              </Link>
              <Link href="/register">
                <Button
                  size="sm"
                  className="bg-blue-600 hover:bg-blue-700 text-white text-xs lg:text-sm h-8 lg:h-9 px-3 lg:px-4 font-bold rounded-xl shadow-2xs transition cursor-pointer"
                >
                  Register
                </Button>
              </Link>
            </div>
          )}
        </div>
      </div>

      {/* Full-width Search Row for Mobile / Android Viewports */}
      <div className="sm:hidden px-3 pb-2.5">
        <form action="/products" method="GET" className="relative flex items-center">
          <input
            type="text"
            name="q"
            placeholder="Search gadgets in Abuja..."
            className="w-full h-10 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 pl-3.5 pr-11 text-xs rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-slate-800 transition font-medium text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
          />
          <button
            type="submit"
            aria-label="Search hardware"
            className="absolute right-1.5 bg-blue-600 hover:bg-blue-700 text-white p-2 rounded-lg transition shrink-0 shadow-2xs cursor-pointer"
          >
            <Search className="w-3.5 h-3.5" />
          </button>
        </form>
      </div>
    </header>
  )
}