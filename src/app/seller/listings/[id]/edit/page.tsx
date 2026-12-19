import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { updateSellerListingAction } from './actions'
import { Button } from '@/components/ui/button'
import { ArrowLeft, Save } from 'lucide-react'

export const dynamic = 'force-dynamic'

export default async function EditSellerListingPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  const { data: product } = await supabase
    .from('products')
    .select('*')
    .eq('id', id)
    .eq('seller_id', user.id)
    .maybeSingle()

  if (!product) notFound()

  async function handleFormAction(formData: FormData): Promise<void> {
    'use server'
    await updateSellerListingAction(formData)
    redirect('/seller/listings')
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs">
        <Link
          href="/seller/listings"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-400 hover:text-blue-600 mb-2"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Listings</span>
        </Link>
        <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
          Edit Product Listing
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          Update pricing, stock quantity, and hardware specifications.
        </p>
      </div>

      <form
        action={handleFormAction}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-7 shadow-xs space-y-5 text-xs"
      >
        <input type="hidden" name="productId" value={product.id} />

        <div>
          <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
            Product Title
          </label>
          <input
            type="text"
            name="title"
            defaultValue={product.title}
            required
            className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-medium"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              Brand
            </label>
            <input
              type="text"
              name="brand"
              defaultValue={product.brand || ''}
              className="w-full h-10 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-medium"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              Model
            </label>
            <input
              type="text"
              name="model"
              defaultValue={product.model || product.specs?.model || ''}
              className="w-full h-10 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-medium"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              Condition
            </label>
            <select
              name="condition"
              defaultValue={product.condition || 'uk_used'}
              className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-medium"
            >
              <option value="brand_new">Brand New (Sealed)</option>
              <option value="open_box">Open Box</option>
              <option value="uk_used">Foreign Used (Clean)</option>
              <option value="fairly_used">Direct Used</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              Price (₦)
            </label>
            <input
              type="number"
              name="price"
              defaultValue={product.price}
              required
              className="w-full h-10 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-black"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              Stock Quantity
            </label>
            <input
              type="number"
              name="quantity"
              min={1}
              defaultValue={product.stock_quantity ?? product.specs?.stock_quantity ?? 1}
              className="w-full h-10 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              Category
            </label>
            <select
              name="category"
              defaultValue={(product.category || 'phones').toLowerCase()}
              className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-medium"
            >
              <option value="phones">Smartphones</option>
              <option value="laptops">Laptops &amp; Workstations</option>
              <option value="desktops">Desktops &amp; Mini-PCs</option>
              <option value="tablets">Tablets</option>
              <option value="monitors">Monitors &amp; Displays</option>
              <option value="gaming">Gaming &amp; Consoles</option>
              <option value="components">PC Components &amp; GPUs</option>
              <option value="networking">Routers &amp; Networking</option>
              <option value="cameras">Cameras &amp; Lenses</option>
              <option value="audio">Audio &amp; Studio Gear</option>
              <option value="accessories">Peripherals &amp; Accessories</option>
            </select>
          </div>
        </div>

        {/* Optional Genuine Promotional Pricing */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800">
          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              Original Reference Price (₦, Optional Discount)
            </label>
            <input
              type="number"
              name="originalPrice"
              min={0}
              defaultValue={product.specs?.original_price || ''}
              placeholder="Leave empty to remove discount"
              className="w-full h-10 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-semibold"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              Offer Expiry Date &amp; Time (Auto-hides after expiry)
            </label>
            <input
              type="datetime-local"
              name="promoExpiresAt"
              defaultValue={
                product.specs?.promo_expires_at
                  ? new Date(product.specs.promo_expires_at).toISOString().slice(0, 16)
                  : ''
              }
              className="w-full h-10 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
            />
          </div>
        </div>

        {(product.category || '').toLowerCase() === 'networking' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Device Type
              </label>
              <input
                type="text"
                name="netDeviceType"
                defaultValue={product.specs?.device_type || ''}
                placeholder="e.g. 5G CPE Router"
                className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Supported Standards
              </label>
              <input
                type="text"
                name="netStandard"
                defaultValue={product.specs?.network_standard || ''}
                placeholder="e.g. Wi-Fi 6E / Starlink"
                className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Ports
              </label>
              <input
                type="text"
                name="netPorts"
                defaultValue={product.specs?.ports || ''}
                placeholder="e.g. 4x Gigabit LAN"
                className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Frequency Bands / SIMs
              </label>
              <input
                type="text"
                name="netBands"
                defaultValue={product.specs?.coverage_bands || ''}
                placeholder="e.g. Dual-Band, All SIMs"
                className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              />
            </div>
          </div>
        )}

        {/* Hardware Specifications */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              Processor (CPU)
            </label>
            <input
              type="text"
              name="processor"
              defaultValue={product.specs?.processor || ''}
              placeholder="e.g. Intel Core i7-13700H"
              className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              Graphics (GPU)
            </label>
            <input
              type="text"
              name="gpu"
              defaultValue={product.specs?.gpu || ''}
              placeholder="e.g. RTX 4060 8GB"
              className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              RAM
            </label>
            <input
              type="text"
              name="ram"
              defaultValue={product.specs?.ram || ''}
              placeholder="e.g. 16GB DDR5"
              className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              Storage
            </label>
            <input
              type="text"
              name="storage"
              defaultValue={product.specs?.storage || ''}
              placeholder="e.g. 512GB NVMe SSD"
              className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              Display / Panel
            </label>
            <input
              type="text"
              name="display"
              defaultValue={product.specs?.display || ''}
              placeholder="e.g. 15.6&quot; 144Hz FHD"
              className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              Battery Health
            </label>
            <input
              type="text"
              name="batteryHealth"
              defaultValue={product.specs?.battery_health || ''}
              placeholder="e.g. 92%"
              className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              Store Warranty
            </label>
            <input
              type="text"
              name="warranty"
              defaultValue={product.specs?.warranty || ''}
              placeholder="e.g. 3 Months Hardware Warranty"
              className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              IMEI / Serial (Private)
            </label>
            <input
              type="text"
              name="serialOrImei"
              defaultValue={product.specs?.serial_number || ''}
              className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono"
            />
          </div>
        </div>

        <div>
          <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
            Description &amp; Condition Notes
          </label>
          <textarea
            name="description"
            rows={4}
            defaultValue={product.description || product.specs?.description || product.specs?.primary_spec || ''}
            required
            className="w-full p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-medium"
          />
        </div>

        <div className="flex justify-end pt-2">
          <Button
            type="submit"
            className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl h-10 px-6 gap-1.5 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save Changes</span>
          </Button>
        </div>
      </form>
    </div>
  )
}