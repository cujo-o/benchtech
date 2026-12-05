'use client'

import { Button } from '@/components/ui/button'
import { Download } from 'lucide-react'

interface ReportRow {
  orderNumber: string
  gross: number
  commission: number
  netPayout: number
  fulfillment: string
  status: string
  date: string
}

export function ReportsCsvExportButton({ rows }: { rows: ReportRow[] }) {
  function handleExport() {
    const header = [
      'Order Number',
      'Gross Amount (NGN)',
      'Marketplace Commission (NGN)',
      'Net Seller Payout (NGN)',
      'Fulfillment',
      'Status',
      'Date',
    ]
    const csvLines = [
      header.join(','),
      ...rows.map((r) =>
        [
          `"${r.orderNumber.replace(/"/g, '""')}"`,
          r.gross,
          r.commission,
          r.netPayout,
          `"${r.fulfillment.replace(/"/g, '""')}"`,
          `"${r.status.replace(/"/g, '""')}"`,
          `"${r.date}"`,
        ].join(',')
      ),
    ]
    const blob = new Blob([csvLines.join('\n')], {
      type: 'text/csv;charset=utf-8;',
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `benchtech-sales-report-${new Date().toISOString().slice(0, 10)}.csv`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={rows.length === 0}
      onClick={handleExport}
      className="h-10 px-4 rounded-xl text-xs font-bold gap-1.5 border-slate-200 dark:border-slate-700 cursor-pointer"
    >
      <Download className="w-3.5 h-3.5 text-blue-600" />
      <span>Export CSV</span>
    </Button>
  )
}
