import Link from 'next/link'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getAdminDb } from '@/lib/supabase/admin'
import {
  computeSellerReputation,
  invalidateSellerReputationCache,
} from '@/lib/reputation/engine'
import {
  GENERAL_OPERATING_AREAS,
  SELLER_SPECIALISATIONS,
  formatLogisticsProviderLabel,
  type DeliveryLogisticsProvider,
} from '@/lib/reputation/storefrontConstants'
import { SellerReputationBar } from '@/components/reputation/SellerReputationBar'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  MapPin,
  ShieldCheck,
  Crown,
  Edit3,
  Truck,
  RotateCcw,
  ExternalLink,
  Tag,
  Clock,
} from 'lucide-react'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'My Storefront & Branding | BenchTech Seller',
}

export default async function SellerStorePage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login?next=/seller/store')
  }

  const [{ data: profile }, { data: products }, rep] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
    supabase
      .from('products')
      .select('id')
      .eq('seller_id', user.id)
      .eq('status', 'published'),
    computeSellerReputation(user.id),
  ])

  const isProMax =
    profile?.seller_plan === 'pro_max' ||
    profile?.subscription_tier === 'pro_max' ||
    profile?.subscription_plan === 'pro_max'

  const isPro =
    isProMax ||
    profile?.seller_plan === 'pro' ||
    profile?.subscription_tier === 'pro' ||
    profile?.subscription_plan === 'professional'

  const publishedProducts = products || []
  const storeName = profile?.business_name || profile?.full_name || 'Vendor Store'
  const ext = rep.storefrontExtended

  async function updateStorefrontAction(formData: FormData): Promise<void> {
    'use server'
    const serverSupabase = await createClient()
    const {
      data: { user: authUser },
    } = await serverSupabase.auth.getUser()

    if (!authUser) return

    const business_name = String(formData.get('business_name') || '').trim().slice(0, 120)
    const bio = String(formData.get('bio') || '').trim().slice(0, 1200)
    const generalArea = String(formData.get('general_area') || 'Abuja').trim().slice(0, 80)
    const specialisations = formData
      .getAll('specialisations')
      .map((s) => String(s).trim())
      .filter((s) =>
        (SELLER_SPECIALISATIONS as readonly string[]).includes(s)
      )
    const areasServed = String(formData.get('areas_served') || '').trim().slice(0, 240)
    const deliveryOptions = String(formData.get('delivery_options') || '').trim().slice(0, 240)
    const estimatedDeliveryTimeframe = String(
      formData.get('estimated_delivery_timeframe') || ''
    )
      .trim()
      .slice(0, 160)
    const pickupAvailable = formData.get('pickup_available') === 'on'
    const rawProvider = String(formData.get('logistics_provider') || 'benchtech_logistics')
    const logisticsProvider: DeliveryLogisticsProvider =
      rawProvider === 'external_courier' || rawProvider === 'both'
        ? rawProvider
        : 'benchtech_logistics'
    const deliveryConditions = String(formData.get('delivery_conditions') || '')
      .trim()
      .slice(0, 300)
    const supportHours = String(formData.get('support_hours') || '').trim().slice(0, 120)

    if (!business_name || bio.length < 30) {
      return
    }

    const now = new Date().toISOString()
    const adminDb = getAdminDb()

    await adminDb
      .from('profiles')
      .update({
        business_name,
        bio,
        district: generalArea,
        delivery_policy: deliveryOptions || estimatedDeliveryTimeframe,
        pickup_policy: deliveryConditions,
        updated_at: now,
      })
      .eq('id', authUser.id)

    await adminDb.from('audit_events').insert({
      actor_id: authUser.id,
      action: 'seller_storefront_profile',
      target_type: 'profile',
      target_id: authUser.id,
      result: 'updated',
      metadata: {
        specialisations,
        generalArea,
        areasServed,
        deliveryOptions,
        estimatedDeliveryTimeframe,
        pickupAvailable,
        logisticsProvider,
        deliveryConditions,
        supportHours,
        updated_at: now,
      },
    })

    invalidateSellerReputationCache(authUser.id)

    revalidatePath('/seller/store')
    revalidatePath('/seller/dashboard')
    revalidatePath('/seller/reputation')
    revalidatePath(`/sellers/${authUser.id}`)
    revalidatePath('/sellers')
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
              My Storefront &amp; Business Profile
            </h1>
            <Badge className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[10px] font-bold">
              {isProMax
                ? 'Pro Max Storefront'
                : isPro
                ? 'Pro Storefront'
                : 'Standard Storefront'}
            </Badge>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Tell buyers what you specialise in, your general operating area, and how you handle delivery—never enter private residential or exact shop addresses here.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link href="/seller/reputation">
            <Button
              size="sm"
              variant="outline"
              className="text-xs font-bold rounded-xl h-9 px-3.5 border-slate-200 dark:border-slate-700 cursor-pointer"
            >
              Reputation ({rep.score}/100)
            </Button>
          </Link>
          <Link href={`/sellers/${user.id}`} target="_blank">
            <Button
              size="sm"
              variant="outline"
              className="text-xs font-bold rounded-xl h-9 px-4 border-slate-200 dark:border-slate-700 gap-1.5 cursor-pointer"
            >
              <span>View Public Storefront</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Button>
          </Link>
        </div>
      </div>

      {/* Live Storefront Preview */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-5 sm:p-7 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-5">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-blue-600 text-white flex items-center justify-center text-2xl font-black overflow-hidden shrink-0">
              {profile?.avatar_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={profile.avatar_url}
                  alt={storeName}
                  className="w-full h-full object-cover"
                />
              ) : (
                storeName[0]?.toUpperCase() || 'S'
              )}
            </div>

            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
                  {storeName}
                </h2>
                {profile?.tech_trust_status === 'verified' && (
                  <Badge className="bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[10px] font-bold flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3" /> Verified Seller
                  </Badge>
                )}
                {isPro && (
                  <Badge className="bg-purple-50 text-purple-700 dark:bg-purple-950 dark:text-purple-300 text-[10px] font-bold flex items-center gap-1">
                    <Crown className="w-3 h-3" /> {isProMax ? 'Pro Max' : 'Pro'}
                  </Badge>
                )}
              </div>

              <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <span>General Operating Area: {ext.generalArea}</span>
              </p>
            </div>
          </div>

          <div className="text-left sm:text-right">
            <span className="text-[10px] font-bold uppercase text-slate-400 block">
              Published Stock
            </span>
            <span className="text-base font-black text-slate-900 dark:text-white">
              {publishedProducts.length} Active {publishedProducts.length === 1 ? 'Item' : 'Items'}
            </span>
          </div>
        </div>

        <SellerReputationBar
          score={rep.score}
          tier={rep.tier}
          tierLabel={rep.tierDef.fullLabel}
          completedOrders={rep.completedOrders}
          hasSufficientHistory={rep.hasSufficientHistory}
          averageRating={rep.averageRating}
          verifiedReviewCount={rep.verifiedReviewCount}
          productAccuracyPercent={rep.productAccuracyPercent}
          fulfilmentRatePercent={rep.fulfilmentRatePercent}
        />

        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
          {profile?.bio ||
            'Add a meaningful business description below explaining the devices you sell, your experience, and how you support buyers.'}
        </p>

        {ext.specialisations.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <Tag className="w-3.5 h-3.5 text-slate-400 mr-1" />
            {ext.specialisations.map((spec) => (
              <Badge
                key={spec}
                variant="outline"
                className="text-[10px] font-bold bg-slate-50 dark:bg-slate-800/70"
              >
                {spec}
              </Badge>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="p-3.5 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-100 dark:border-slate-800 flex items-start gap-2.5">
            <Truck className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <span className="font-bold text-slate-900 dark:text-white block">
                Delivery Arrangements ({formatLogisticsProviderLabel(ext.logisticsProvider)})
              </span>
              <span className="text-slate-500 dark:text-slate-400 block">
                {ext.deliveryOptions}
              </span>
              <span className="text-[11px] text-slate-400 block">
                Est. timeframe: {ext.estimatedDeliveryTimeframe} &bull;{' '}
                {ext.pickupAvailable ? 'Pickup/collection available' : 'Delivery only'}
              </span>
            </div>
          </div>

          <div className="p-3.5 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-100 dark:border-slate-800 flex items-start gap-2.5">
            <RotateCcw className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <span className="font-bold text-slate-900 dark:text-white block">
                Inspection, Areas Served &amp; Hours
              </span>
              <span className="text-slate-500 dark:text-slate-400 block">
                {ext.deliveryConditions}
              </span>
              <span className="text-[11px] text-slate-400 flex items-center gap-1 pt-0.5">
                <Clock className="w-3 h-3" /> {ext.supportHours}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Storefront Editor Form */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-5 sm:p-7 shadow-xs space-y-5">
        <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
          <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Edit3 className="w-4 h-4 text-blue-600" />
            Update Storefront Information, Specialisations &amp; Delivery
          </h3>
        </div>

        <form action={updateStorefrontAction} className="space-y-5 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                Store / Business Name *
              </label>
              <input
                name="business_name"
                defaultValue={profile?.business_name || profile?.full_name || ''}
                required
                className="w-full h-10 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-medium"
              />
            </div>

            <div>
              <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                General Operating Area *
              </label>
              <select
                name="general_area"
                defaultValue={
                  (GENERAL_OPERATING_AREAS as readonly string[]).includes(ext.generalArea)
                    ? ext.generalArea
                    : 'Wuse 2 / Banex, Abuja'
                }
                required
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-medium"
              >
                {GENERAL_OPERATING_AREAS.map((area) => (
                  <option key={area} value={area}>
                    {area}
                  </option>
                ))}
              </select>
              <p className="text-[10px] text-slate-400 mt-1">
                Shown publicly so nearby buyers can discover your store without exposing any exact shop or residential address.
              </p>
            </div>
          </div>

          <div>
            <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
              Business Description * (Minimum 40 characters)
            </label>
            <textarea
              name="bio"
              defaultValue={profile?.bio || ''}
              rows={4}
              minLength={40}
              required
              placeholder="Explain what your business does, the technology products you sell, your hardware testing process, experience, and customer service approach..."
              className="w-full p-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-medium"
            />
          </div>

          {/* Areas of Specialisation */}
          <div className="space-y-2">
            <label className="font-bold text-slate-700 dark:text-slate-300 block">
              Areas of Specialisation (Select all that apply)
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              {SELLER_SPECIALISATIONS.map((spec) => (
                <label
                  key={spec}
                  className="flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 cursor-pointer hover:border-blue-400"
                >
                  <input
                    type="checkbox"
                    name="specialisations"
                    value={spec}
                    defaultChecked={ext.specialisations.includes(spec)}
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                    {spec}
                  </span>
                </label>
              ))}
            </div>
          </div>

          {/* Delivery Arrangements Section */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-4">
            <h4 className="text-xs font-black uppercase tracking-wider text-slate-500">
              Delivery &amp; Collection Arrangements
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                  General Areas Served
                </label>
                <input
                  name="areas_served"
                  defaultValue={ext.areasServed}
                  placeholder="e.g. Abuja Metro (Wuse, Garki, Maitama, Gwarinpa, Jabi)"
                  className="w-full h-10 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-medium"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                  Logistics Provider Used
                </label>
                <select
                  name="logistics_provider"
                  defaultValue={ext.logisticsProvider}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-medium"
                >
                  <option value="benchtech_logistics">BenchTech Abuja Logistics</option>
                  <option value="external_courier">Seller-Arranged External Courier</option>
                  <option value="both">Both BenchTech Logistics &amp; External Courier</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                  Available Delivery Options
                </label>
                <input
                  name="delivery_options"
                  defaultValue={ext.deliveryOptions}
                  placeholder="e.g. Doorstep Abuja dispatch with inspection before OTP"
                  className="w-full h-10 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-medium"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                  Estimated Delivery Timeframe (Realistic, Non-Guaranteed)
                </label>
                <input
                  name="estimated_delivery_timeframe"
                  defaultValue={ext.estimatedDeliveryTimeframe}
                  placeholder="e.g. Same-day to 24 hours within Abuja (estimated)"
                  className="w-full h-10 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-medium"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                  Delivery &amp; Inspection Conditions
                </label>
                <input
                  name="delivery_conditions"
                  defaultValue={ext.deliveryConditions}
                  placeholder="e.g. Inspect physical specs before sharing 6-digit OTP"
                  className="w-full h-10 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-medium"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                  Business Support Hours
                </label>
                <input
                  name="support_hours"
                  defaultValue={ext.supportHours}
                  placeholder="e.g. Mon–Sat, 9:00 AM – 6:00 PM WAT"
                  className="w-full h-10 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-medium"
                />
              </div>
            </div>

            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                name="pickup_available"
                defaultChecked={ext.pickupAvailable}
                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <span className="font-bold text-slate-700 dark:text-slate-300">
                Verified in-person pickup / collection is available for paid BenchTech orders
              </span>
            </label>
          </div>

          <div className="flex justify-end pt-2">
            <Button
              type="submit"
              className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs h-10 px-6 rounded-xl cursor-pointer"
            >
              Save Storefront Profile
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}
