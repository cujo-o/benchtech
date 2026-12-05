'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  saveBranchAction,
  updateBranchStockAction,
  initiateStockTransferAction,
  confirmStockTransferReceiptAction,
  assignOrderToBranchAction,
  type SellerBranch,
  type BranchStockTransfer,
} from '@/app/seller/proActions'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Building2,
  ArrowLeftRight,
  MapPin,
  Phone,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Package,
  ClipboardList,
} from 'lucide-react'

interface SimpleProduct {
  id: string
  title: string
  price: number
  stock_quantity?: number | null
}

interface SimpleOrder {
  id: string
  order_number?: string | null
  total_amount?: number | null
  order_status?: string | null
  created_at: string
  assignedBranchId?: string | null
}

interface Props {
  branches: SellerBranch[]
  transfers: BranchStockTransfer[]
  products: SimpleProduct[]
  orders: SimpleOrder[]
}

const ABUJA_DISTRICTS = [
  'Wuse 2',
  'Banex / Wuse',
  'Garki',
  'Maitama',
  'Gwarinpa',
  'Utako',
  'Jabi',
  'Central Area',
  'Kubwa',
  'Lugbe',
  'Apo',
  'Asokoro',
]

export function BranchesClient({ branches, transfers, products, orders }: Props) {
  const router = useRouter()
  const [name, setName] = useState('')
  const [district, setDistrict] = useState('Wuse 2')
  const [address, setAddress] = useState('')
  const [phone, setPhone] = useState('')
  const [operatingHours, setOperatingHours] = useState('Mon–Sat, 9:00 AM – 6:30 PM')
  const [managerName, setManagerName] = useState('')

  const [selectedBranchId, setSelectedBranchId] = useState(branches[0]?.id || '')
  const [stockProdId, setStockProdId] = useState(products[0]?.id || '')
  const [stockQty, setStockQty] = useState(5)
  const [lowThreshold, setLowThreshold] = useState(2)

  // Stock Transfer Form
  const [fromBranchId, setFromBranchId] = useState(branches[0]?.id || '')
  const [toBranchId, setToBranchId] = useState(branches[1]?.id || '')
  const [transferProdId, setTransferProdId] = useState(products[0]?.id || '')
  const [transferQty, setTransferQty] = useState(1)
  const [transferNote, setTransferNote] = useState('')

  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState<{
    type: 'error' | 'success'
    message: string
  } | null>(null)

  async function handleAddBranch(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setFeedback(null)
    const res = await saveBranchAction({
      name,
      district,
      address,
      phone,
      operatingHours,
      managerName,
      isPrimary: branches.length === 0,
    })
    setBusy(false)
    if (res.error) {
      setFeedback({ type: 'error', message: res.error })
      return
    }
    setName('')
    setAddress('')
    setPhone('')
    setManagerName('')
    setFeedback({ type: 'success', message: 'Branch registered under your seller account.' })
    router.refresh()
  }

  async function handleUpdateStock(e: React.FormEvent) {
    e.preventDefault()
    if (!selectedBranchId || !stockProdId) return
    setBusy(true)
    setFeedback(null)
    const res = await updateBranchStockAction({
      branchId: selectedBranchId,
      productId: stockProdId,
      quantity: stockQty,
      lowStockThreshold: lowThreshold,
    })
    setBusy(false)
    if (res.error) {
      setFeedback({ type: 'error', message: res.error })
      return
    }
    setFeedback({ type: 'success', message: 'Branch-specific inventory updated.' })
    router.refresh()
  }

  async function handleInitiateTransfer(e: React.FormEvent) {
    e.preventDefault()
    const prod = products.find((p) => p.id === transferProdId)
    if (!prod) return
    setBusy(true)
    setFeedback(null)
    const res = await initiateStockTransferAction({
      fromBranchId,
      toBranchId,
      productId: prod.id,
      productTitle: prod.title,
      quantity: transferQty,
      note: transferNote,
    })
    setBusy(false)
    if (res.error) {
      setFeedback({ type: 'error', message: res.error })
      return
    }
    setTransferNote('')
    setFeedback({
      type: 'success',
      message: 'Stock transfer initiated. Receiving branch can now confirm receipt.',
    })
    router.refresh()
  }

  async function handleConfirmTransfer(transferId: string) {
    setBusy(true)
    setFeedback(null)
    const res = await confirmStockTransferReceiptAction(transferId)
    setBusy(false)
    if (res.error) {
      setFeedback({ type: 'error', message: res.error })
      return
    }
    setFeedback({
      type: 'success',
      message: 'Transfer receipt confirmed — sending and receiving branch inventories updated.',
    })
    router.refresh()
  }

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          className={`p-3.5 rounded-2xl border text-xs font-semibold ${
            feedback.type === 'error'
              ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-700 dark:text-red-300'
              : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200'
          }`}
        >
          {feedback.message}
        </div>
      )}

      {/* Branch Overview Cards */}
      {branches.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
          {branches.map((b) => {
            const stockEntries = Object.entries(b.stockByProduct || {})
            const totalUnits = stockEntries.reduce(
              (sum, [, v]) => sum + Number(v.quantity || 0),
              0
            )
            const lowStockItems = stockEntries.filter(
              ([, v]) => Number(v.quantity || 0) <= Number(v.lowStockThreshold ?? 2)
            ).length
            const branchOrders = orders.filter((o) => o.assignedBranchId === b.id)
            const branchRevenue = branchOrders.reduce(
              (sum, o) => sum + Number(o.total_amount || 0),
              0
            )

            return (
              <div
                key={b.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-black text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Building2 className="w-4 h-4 text-blue-600" />
                      {b.name}
                    </h3>
                    <p className="text-[11px] text-slate-500">{b.district}, Abuja</p>
                  </div>
                  {b.isPrimary && (
                    <Badge className="bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300 text-[9px] font-bold">
                      Primary
                    </Badge>
                  )}
                </div>

                <div className="space-y-1 text-[11px] text-slate-500">
                  <p className="flex items-start gap-1.5">
                    <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>{b.address}</span>
                  </p>
                  {b.phone && (
                    <p className="flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 shrink-0" />
                      <span>{b.phone}</span>
                    </p>
                  )}
                  <p className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    <span>{b.operatingHours || 'Mon–Sat, 9am–6pm'}</span>
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-center">
                  <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                    <span className="text-[9px] uppercase text-slate-400 block">Units</span>
                    <strong className="text-slate-900 dark:text-white">{totalUnits}</strong>
                  </div>
                  <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                    <span className="text-[9px] uppercase text-slate-400 block">Orders</span>
                    <strong className="text-slate-900 dark:text-white">{branchOrders.length}</strong>
                  </div>
                  <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                    <span className="text-[9px] uppercase text-slate-400 block">Sales</span>
                    <strong className="text-emerald-600 dark:text-emerald-400">
                      ₦{Math.round(branchRevenue / 1000)}k
                    </strong>
                  </div>
                </div>

                {lowStockItems > 0 && (
                  <p className="text-[11px] font-bold text-amber-700 dark:text-amber-300 flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    {lowStockItems} product(s) at or below low-stock alert threshold
                  </p>
                )}
              </div>
            )
          })}
        </div>
      )}

      {/* Register Branch + Branch Inventory Allocation */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start text-xs">
        <form
          onSubmit={handleAddBranch}
          className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 space-y-3"
        >
          <h2 className="font-black text-sm border-b border-slate-100 dark:border-slate-800 pb-2.5">
            Register New Physical Branch
          </h2>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Branch Name (e.g. Banex Plaza Flagship)"
            className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            >
              {ABUJA_DISTRICTS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Branch phone"
              className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            />
          </div>
          <input
            type="text"
            required
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Suite / Shop number & street address"
            className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={managerName}
              onChange={(e) => setManagerName(e.target.value)}
              placeholder="Branch Manager"
              className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            />
            <input
              type="text"
              value={operatingHours}
              onChange={(e) => setOperatingHours(e.target.value)}
              placeholder="Operating hours"
              className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            />
          </div>
          <Button
            type="submit"
            disabled={busy}
            className="w-full h-10 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-xs cursor-pointer"
          >
            {busy && <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />}
            Register Branch
          </Button>
        </form>

        {/* Branch-Specific Inventory & Inter-Branch Stock Transfers (7 cols) */}
        <div className="lg:col-span-7 space-y-5">
          {branches.length > 0 && products.length > 0 && (
            <form
              onSubmit={handleUpdateStock}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 space-y-3"
            >
              <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-2.5">
                <Package className="w-4 h-4 text-emerald-600" />
                <h2 className="font-black text-sm">Assign Branch-Specific Stock</h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <select
                  value={selectedBranchId}
                  onChange={(e) => setSelectedBranchId(e.target.value)}
                  className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.district})
                    </option>
                  ))}
                </select>
                <select
                  value={stockProdId}
                  onChange={(e) => setStockProdId(e.target.value)}
                  className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
                <label className="space-y-1">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">
                    Units at Branch
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={stockQty}
                    onChange={(e) => setStockQty(Number(e.target.value))}
                    className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">
                    Low-Stock Alert Threshold
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={lowThreshold}
                    onChange={(e) => setLowThreshold(Number(e.target.value))}
                    className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                </label>
              </div>
              <Button
                type="submit"
                disabled={busy}
                className="h-9 px-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs cursor-pointer"
              >
                Save Branch Stock Level
              </Button>
            </form>
          )}

          {/* Inter-Branch Stock Transfers */}
          {branches.length >= 2 && products.length > 0 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 space-y-4">
              <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-2.5">
                <ArrowLeftRight className="w-4 h-4 text-purple-600" />
                <h2 className="font-black text-sm">Auditable Inter-Branch Stock Transfers</h2>
              </div>

              <form onSubmit={handleInitiateTransfer} className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <select
                  value={fromBranchId}
                  onChange={(e) => setFromBranchId(e.target.value)}
                  className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      From: {b.name}
                    </option>
                  ))}
                </select>
                <select
                  value={toBranchId}
                  onChange={(e) => setToBranchId(e.target.value)}
                  className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      To: {b.name}
                    </option>
                  ))}
                </select>
                <select
                  value={transferProdId}
                  onChange={(e) => setTransferProdId(e.target.value)}
                  className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={1}
                  value={transferQty}
                  onChange={(e) => setTransferQty(Number(e.target.value))}
                  placeholder="Quantity"
                  className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
                <input
                  type="text"
                  value={transferNote}
                  onChange={(e) => setTransferNote(e.target.value)}
                  placeholder="Transfer note / rider name (optional)"
                  className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 sm:col-span-2"
                />
                <Button
                  type="submit"
                  disabled={busy}
                  className="sm:col-span-2 h-10 bg-purple-600 hover:bg-purple-700 text-white rounded-xl font-bold text-xs cursor-pointer"
                >
                  Initiate Stock Transfer
                </Button>
              </form>

              {transfers.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  {transfers.map((t) => (
                    <div
                      key={t.id}
                      className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div>
                        <p className="font-bold text-slate-900 dark:text-white">
                          {t.quantity}× {t.productTitle}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {t.fromBranchName} → {t.toBranchName} •{' '}
                          {new Date(t.createdAt).toLocaleDateString('en-NG')}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge
                          className={`text-[10px] uppercase font-bold ${
                            t.status === 'confirmed'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-amber-50 text-amber-800'
                          }`}
                        >
                          {t.status}
                        </Badge>
                        {t.status === 'pending' && (
                          <Button
                            type="button"
                            size="xs"
                            disabled={busy}
                            onClick={() => handleConfirmTransfer(t.id)}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] rounded-lg gap-1 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3 h-3" /> Confirm Receipt
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Branch Order Assignment */}
      {branches.length > 0 && orders.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 space-y-3 text-xs">
          <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-2.5">
            <ClipboardList className="w-4 h-4 text-blue-600" />
            <h2 className="font-black text-sm">Assign Orders to Fulfillment Branch</h2>
          </div>
          <div className="space-y-2">
            {orders.slice(0, 12).map((o) => (
              <div
                key={o.id}
                className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 flex flex-wrap items-center justify-between gap-2"
              >
                <div>
                  <span className="font-mono font-bold text-slate-900 dark:text-white">
                    #{o.order_number || o.id.slice(0, 8)}
                  </span>
                  <span className="text-slate-500 ml-2">
                    ₦{Number(o.total_amount || 0).toLocaleString()} • {o.order_status || 'paid'}
                  </span>
                </div>
                <select
                  defaultValue={o.assignedBranchId || ''}
                  onChange={async (e) => {
                    const bId = e.target.value
                    const bObj = branches.find((b) => b.id === bId)
                    if (!bObj) return
                    await assignOrderToBranchAction(o.id, bObj.id, bObj.name)
                    router.refresh()
                  }}
                  className="h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                >
                  <option value="">Unassigned branch...</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.district})
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
