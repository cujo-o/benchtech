'use client'

import { useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { Users, Search, Phone } from 'lucide-react'

export interface CustomerDirectoryRow {
  id: string
  name: string
  phone: string | null
  totalOrders: number
  totalSpent: number
  lastContact: string
  type: 'paying_customer' | 'enquirer'
}

export function CustomersDirectoryClient({
  customers,
}: {
  customers: CustomerDirectoryRow[]
}) {
  const [query, setQuery] = useState('')
  const q = query.trim().toLowerCase()

  const filtered = customers.filter(
    (c) =>
      !q ||
      c.name.toLowerCase().includes(q) ||
      (c.phone || '').toLowerCase().includes(q)
  )

  return (
    <Card className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 shadow-2xs space-y-4">
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search customers by name or phone..."
          className="w-full h-10 pl-9 pr-3 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-blue-600"
        />
      </div>

      <div className="overflow-x-auto pt-1">
        <table className="w-full text-left text-xs min-w-[600px]">
          <thead>
            <tr className="border-b border-slate-100 dark:border-slate-800 text-slate-400 font-bold uppercase text-[10px] tracking-wider">
              <th className="pb-3">Customer</th>
              <th className="pb-3">Phone</th>
              <th className="pb-3">Relationship</th>
              <th className="pb-3">Orders</th>
              <th className="pb-3">Total Spend</th>
              <th className="pb-3 text-right">Last Interaction</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.length > 0 ? (
              filtered.map((c) => {
                const hasCallablePhone =
                  Boolean(c.phone) && /^[\d+\s()-]{7,}$/.test(c.phone || '')
                return (
                  <tr
                    key={c.id}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition"
                  >
                    <td className="py-3.5 font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <div className="w-7 h-7 rounded-full bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 text-xs font-black flex items-center justify-center shrink-0">
                        {c.name[0]?.toUpperCase() || 'B'}
                      </div>
                      <span>{c.name}</span>
                    </td>
                    <td className="py-3.5 text-slate-600 dark:text-slate-300 font-medium">
                      {hasCallablePhone ? (
                        <a
                          href={`tel:${c.phone}`}
                          className="hover:text-blue-600 dark:hover:text-blue-400 inline-flex items-center gap-1"
                        >
                          <Phone className="w-3 h-3 text-slate-400" /> {c.phone}
                        </a>
                      ) : (
                        <span className="text-slate-400">Not shared</span>
                      )}
                    </td>
                    <td className="py-3.5">
                      {c.type === 'paying_customer' ? (
                        <Badge className="bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800 text-[10px]">
                          Paying Customer
                        </Badge>
                      ) : (
                        <Badge className="bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border-none text-[10px]">
                          Enquirer
                        </Badge>
                      )}
                    </td>
                    <td className="py-3.5 font-bold text-slate-800 dark:text-slate-200">
                      {c.totalOrders}
                    </td>
                    <td className="py-3.5 font-black text-slate-900 dark:text-white">
                      ₦{c.totalSpent.toLocaleString()}
                    </td>
                    <td className="py-3.5 text-right text-slate-400">
                      {new Date(c.lastContact).toLocaleDateString('en-NG')}
                    </td>
                  </tr>
                )
              })
            ) : (
              <tr>
                <td colSpan={6} className="py-12 text-center text-slate-400 space-y-2">
                  <Users className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                  <p className="font-semibold text-xs">
                    No matching customer records found.
                  </p>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </Card>
  )
}
