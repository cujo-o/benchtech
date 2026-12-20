export const SELLER_SPECIALISATIONS = [
  'Smartphones & Mobile Devices',
  'Laptops & Computers',
  'Computer Components',
  'Gaming Equipment',
  'Networking Equipment',
  'Servers & Enterprise Technology',
  'Audio & Camera Equipment',
  'Smart Devices & Accessories',
] as const

export type SellerSpecialisation = (typeof SELLER_SPECIALISATIONS)[number]

/**
 * General operating areas for public storefront display & buyer filtering.
 * Intentionally excludes exact street addresses, shop numbers, buildings, or private residences.
 */
export const GENERAL_OPERATING_AREAS = [
  'Wuse, Abuja',
  'Wuse 2 / Banex, Abuja',
  'Garki, Abuja',
  'Maitama, Abuja',
  'Gwarinpa, Abuja',
  'Kubwa, Abuja',
  'Asokoro, Abuja',
  'Utako, Abuja',
  'Jabi, Abuja',
  'Area 11, Abuja',
  'Lugbe, Abuja',
  'Lokogoma, Abuja',
  'Guzape, Abuja',
  'Idu / Life Camp, Abuja',
  'Ikeja, Lagos',
  'Lekki, Lagos',
  'Victoria Island, Lagos',
  'Port Harcourt, Rivers State',
] as const

export type DeliveryLogisticsProvider =
  | 'benchtech_logistics'
  | 'external_courier'
  | 'both'

export interface SellerStorefrontExtendedProfile {
  specialisations: string[]
  generalArea: string
  areasServed: string
  deliveryOptions: string
  estimatedDeliveryTimeframe: string
  pickupAvailable: boolean
  logisticsProvider: DeliveryLogisticsProvider
  deliveryConditions: string
  supportHours: string
}

export const DEFAULT_STOREFRONT_EXTENDED: SellerStorefrontExtendedProfile = {
  specialisations: [],
  generalArea: 'Abuja',
  areasServed: 'Abuja Metro (Wuse, Garki, Maitama, Gwarinpa, Jabi, Utako & surrounding areas)',
  deliveryOptions: 'Doorstep courier delivery with physical inspection before OTP handover',
  estimatedDeliveryTimeframe: 'Same-day to 24 hours within Abuja (estimated, not guaranteed)',
  pickupAvailable: false,
  logisticsProvider: 'benchtech_logistics',
  deliveryConditions:
    'Buyer inspects physical hardware and recorded specs on arrival before sharing their 6-digit Handover OTP.',
  supportHours: 'Mon–Sat, 9:00 AM – 6:00 PM WAT',
}

/**
 * Normalizes a raw district/area string into a clean general operating area display
 * (never exposing exact street numbers or detailed residential addresses).
 */
export function formatGeneralOperatingArea(rawDistrict?: string | null): string {
  const cleaned = String(rawDistrict || '').trim()
  if (!cleaned) return 'Abuja'
  // If it already includes a city/state separator like "Wuse, Abuja" or "Ikeja, Lagos", keep it
  if (cleaned.includes(',')) return cleaned
  if (cleaned.toLowerCase() === 'abuja') return 'Abuja'
  return `${cleaned}, Abuja`
}

export function formatLogisticsProviderLabel(
  provider?: DeliveryLogisticsProvider | string | null
): string {
  if (provider === 'external_courier') return 'Seller-Arranged External Courier'
  if (provider === 'both') return 'BenchTech Logistics & External Courier'
  return 'BenchTech Abuja Logistics'
}
