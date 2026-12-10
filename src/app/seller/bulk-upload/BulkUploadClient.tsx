'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  bulkCreateProductListingsAction,
  getMyListingBillingSummaryAction,
} from '@/app/seller/listings/actions'
import type { SellerListingBillingSummary } from '@/lib/seller/listingBilling'
import { AddFundsModal } from '@/components/ads/AddFundsModal'
import { BuyListingPackModal } from '@/components/seller/BuyListingPackModal'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import {
  Upload,
  Download,
  CheckCircle2,
  AlertCircle,
  FileSpreadsheet,
  Loader2,
  ArrowRight,
  Gift,
  Wallet,
} from 'lucide-react'

function parseCsvLine(line: string): string[] {
  const result: string[] = []
  let current = ''
  let inQuotes = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"'
        i++
      } else {
        inQuotes = !inQuotes
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim())
      current = ''
    } else {
      current += ch
    }
  }
  result.push(current.trim())
  return result
}

interface ParsedValidRow {
  title: string
  brand: string
  category: string
  price: number
  condition: string
  stock_quantity: number
  description: string
  status: string
}

interface ParsedInvalidRow {
  rowNumber: number
  reason: string
}

export function BulkUploadClient({
  initialBilling,
  userEmail,
}: {
  initialBilling: SellerListingBillingSummary
  userEmail: string
}) {
  const router = useRouter()

  const [billing, setBilling] = useState<SellerListingBillingSummary>(initialBilling)
  const [file, setFile] = useState<File | null>(null)
  const [parsedCount, setParsedCount] = useState(0)
  const [validRows, setValidRows] = useState<ParsedValidRow[]>([])
  const [invalidRows, setInvalidRows] = useState<ParsedInvalidRow[]>([])
  const [uploading, setUploading] = useState(false)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const batchFreeUsed = Math.min(validRows.length, billing.remainingFreeCredits)
  const batchPaidCount = Math.max(0, validRows.length - batchFreeUsed)
  const batchTotalFee = billing.isAdminBypass
    ? 0
    : batchPaidCount * billing.extraListingFeeNaira

  const downloadTemplate = () => {
    const csvContent =
      'title,brand,category,price,condition,stock_quantity,description\n' +
      '"iPhone 14 Pro 256GB",Apple,phones,780000,open_box,2,"Clean unlocked iPhone, 94% battery health, box included"\n' +
      '"HP EliteBook 840 G7",HP,laptops,345000,uk_used,3,"Core i5 10th Gen, 16GB RAM, 512GB NVMe SSD"'

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'benchtech_product_import_template.csv'
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0]
    if (!selected) return

    setFile(selected)
    setSuccessMsg(null)
    setErrorMsg(null)

    const reader = new FileReader()
    reader.onload = (event) => {
      const text = String(event.target?.result || '')
      const lines = text
        .replace(/\r\n/g, '\n')
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)

      if (lines.length < 2) {
        setErrorMsg('CSV must contain a header row and at least one product row.')
        return
      }

      const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase())
      const valid: ParsedValidRow[] = []
      const invalid: ParsedInvalidRow[] = []

      for (let i = 1; i < lines.length; i++) {
        const values = parseCsvLine(lines[i])
        const rowData: Record<string, string> = {}

        headers.forEach((h, idx) => {
          rowData[h] = values[idx] || ''
        })

        const hasTitle = Boolean(rowData.title)
        const priceNum = Number(String(rowData.price || '').replace(/[^\d.]/g, ''))
        const hasPrice = Number.isFinite(priceNum) && priceNum > 0
        const hasCategory = Boolean(rowData.category)
        const qtyRaw = Number(rowData.stock_quantity || rowData.stock || 1)
        const stockQuantity = Number.isFinite(qtyRaw) && qtyRaw > 0 ? Math.floor(qtyRaw) : 1

        if (hasTitle && hasPrice && hasCategory) {
          valid.push({
            title: rowData.title,
            brand: rowData.brand || 'Hardware',
            category: rowData.category.toLowerCase(),
            price: Math.round(priceNum),
            condition: rowData.condition || 'uk_used',
            stock_quantity: stockQuantity,
            description: rowData.description || '',
            status: 'published',
          })
        } else {
          invalid.push({
            rowNumber: i + 1,
            reason: !hasTitle
              ? 'Missing product title'
              : !hasPrice
              ? 'Invalid or missing price'
              : 'Missing category',
          })
        }
      }

      setParsedCount(lines.length - 1)
      setValidRows(valid)
      setInvalidRows(invalid)
    }

    reader.readAsText(selected)
  }

  const handleUpload = async () => {
    if (validRows.length === 0) return

    setUploading(true)
    setErrorMsg(null)

    try {
      const res = await bulkCreateProductListingsAction(
        validRows.map((r) => ({
          title: r.title,
          brand: r.brand,
          category: r.category,
          price: r.price,
          condition: r.condition,
          stock_quantity: r.stock_quantity,
          description: r.description,
        }))
      )

      if (res.error) {
        setErrorMsg(res.error)
        return
      }

      const feeNote =
        res.chargedNaira && res.chargedNaira > 0
          ? ` (${res.freeCreditsUsed || 0} gifted + ${res.paidListingsCount || 0} billed ₦${res.chargedNaira.toLocaleString()} from wallet)`
          : ` (used ${res.freeCreditsUsed || res.importedCount || validRows.length} gifted credit(s))`

      setSuccessMsg(
        `Successfully imported ${res.importedCount || validRows.length} product(s) into your live inventory${feeNote}.`
      )
      setFile(null)
      setValidRows([])
      setInvalidRows([])
      const fresh = await getMyListingBillingSummaryAction()
      if (fresh) setBilling(fresh)
      router.refresh()
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to insert products.')
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xs">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
              Bulk Product Upload
            </h1>
            <Badge className="bg-purple-100 dark:bg-purple-950 text-purple-800 dark:text-purple-300 text-[10px] font-black uppercase">
              Pro Feature
            </Badge>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Import multiple gadgets directly into your Abuja inventory using quoted RFC-compliant CSV files.
          </p>
        </div>

        <Button
          onClick={downloadTemplate}
          variant="outline"
          className="border-slate-200 dark:border-slate-700 font-bold text-xs h-10 rounded-xl gap-2 cursor-pointer"
        >
          <Download className="w-4 h-4 text-blue-600" /> Download CSV Template
        </Button>
      </div>

      {/* Live Credits & Wallet Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-4 sm:p-5 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <div className="flex items-center gap-2">
            <Gift className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="font-bold text-slate-900 dark:text-white">
              {billing.remainingFreeCredits} Gifted Credits Remaining
            </span>
          </div>
          <span className="text-slate-300 dark:text-slate-700 hidden sm:inline">|</span>
          <div className="flex items-center gap-2">
            <Wallet className="w-4 h-4 text-blue-600 shrink-0" />
            <span className="font-bold text-slate-900 dark:text-white">
              Wallet: ₦{billing.walletBalanceNaira.toLocaleString()}
            </span>
            <span className="text-slate-400">
              (₦{billing.extraListingFeeNaira.toLocaleString()} per extra listing)
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <BuyListingPackModal
            unitFeeNaira={billing.extraListingFeeNaira}
            userEmail={userEmail}
            buttonLabel="Buy Listing Pack"
          />
          <AddFundsModal currentBalance={billing.walletBalanceNaira.toLocaleString()} />
        </div>
      </div>

      {successMsg && (
        <div className="p-4 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 text-xs rounded-2xl font-bold flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>{successMsg}</span>
          </div>
          <Link
            href="/seller/listings"
            className="text-xs text-emerald-700 dark:text-emerald-300 underline"
          >
            View In Listings →
          </Link>
        </div>
      )}

      {errorMsg && (
        <div className="p-4 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-xs rounded-2xl font-bold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <Card className="rounded-3xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-8 sm:p-12 text-center hover:border-blue-500 transition shadow-2xs">
        <div className="max-w-md mx-auto space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-blue-50 dark:bg-blue-950 text-blue-600 dark:text-blue-400 flex items-center justify-center mx-auto">
            <Upload className="w-8 h-8" />
          </div>
          <div>
            <h3 className="text-base font-black text-slate-900 dark:text-white">
              {file ? file.name : 'Select a CSV file to import products'}
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Supports commas inside quoted descriptions and writes directly to `stock_quantity`.
            </p>
          </div>
          <div className="flex justify-center gap-3 pt-2">
            <input
              type="file"
              accept=".csv"
              onChange={handleFileChange}
              className="hidden"
              id="bulk-file-input"
            />
            <label
              htmlFor="bulk-file-input"
              className="inline-flex items-center justify-center bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs h-10 px-6 rounded-xl cursor-pointer"
            >
              {file ? 'Choose Different File' : 'Browse CSV File'}
            </label>
          </div>
        </div>
      </Card>

      {file && (
        <Card className="rounded-3xl border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-2xs space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <FileSpreadsheet className="w-6 h-6 text-blue-600" />
              <div>
                <p className="text-xs font-bold text-slate-900 dark:text-white">{file.name}</p>
                <p className="text-[11px] text-slate-400">{parsedCount} total rows parsed</p>
              </div>
            </div>
            <Badge className="bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 text-xs font-bold">
              {validRows.length} Valid
            </Badge>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3.5 bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 rounded-2xl flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <div>
                <span className="font-bold text-emerald-900 dark:text-emerald-200">
                  {validRows.length} Products Ready
                </span>
                <p className="text-emerald-700 dark:text-emerald-300 text-[11px]">
                  Valid title, price, category, and stock quantity
                </p>
              </div>
            </div>

            <div className="p-3.5 bg-amber-50/60 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-2xl flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
              <div>
                <span className="font-bold text-amber-900 dark:text-amber-200">
                  {invalidRows.length} Rows Skipped
                </span>
                <p className="text-amber-700 dark:text-amber-300 text-[11px]">
                  Missing required price, title, or category
                </p>
              </div>
            </div>
          </div>

          {invalidRows.length > 0 && (
            <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-200 dark:border-slate-700 text-xs space-y-1.5">
              <p className="font-bold text-slate-700 dark:text-slate-300 text-[11px] uppercase">
                Validation Warnings:
              </p>
              {invalidRows.slice(0, 5).map((inv) => (
                <p key={inv.rowNumber} className="text-slate-500 text-[11px]">
                  • Row {inv.rowNumber}: {inv.reason}
                </p>
              ))}
            </div>
          )}

          {validRows.length > 0 && (
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs flex flex-wrap items-center justify-between gap-2">
              <span className="text-slate-600 dark:text-slate-300 font-semibold">
                Batch billing: <strong>{batchFreeUsed}</strong> gifted free
                {batchPaidCount > 0
                  ? ` + ${batchPaidCount} extra × ₦${billing.extraListingFeeNaira.toLocaleString()}`
                  : ''}
              </span>
              <span className="font-black text-blue-600 dark:text-blue-400">
                Wallet Deduction: ₦{batchTotalFee.toLocaleString()}
              </span>
            </div>
          )}

          <div className="pt-2 flex justify-end gap-2">
            <Button
              type="button"
              onClick={() => {
                setFile(null)
                setValidRows([])
                setInvalidRows([])
              }}
              variant="outline"
              size="sm"
              className="text-xs font-bold rounded-xl h-10 cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleUpload}
              disabled={validRows.length === 0 || uploading}
              size="sm"
              className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl h-10 px-5 gap-2 cursor-pointer"
            >
              {uploading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> Importing...
                </>
              ) : (
                <>
                  Import {validRows.length} Products <ArrowRight className="w-3.5 h-3.5" />
                </>
              )}
            </Button>
          </div>
        </Card>
      )}
    </div>
  )
}
