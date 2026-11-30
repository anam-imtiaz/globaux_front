'use client'

import { useState, useEffect } from 'react'
import { TrendingUp } from 'lucide-react'
import FeeForcastingReportTable, { type AssociateEntry } from '@/components/reports/FeeForcastingReportTable'
import { API_BASE, getToken } from '@/lib/auth'

export default function FeeForcastingReportPage() {
  const [associates, setAssociates] = useState<AssociateEntry[]>([])
  const [grandTotal, setGrandTotal] = useState<number>(0)
  const [loading, setLoading]       = useState(true)
  const [fetchError, setFetchError] = useState<string | null>(null)

  useEffect(() => {
    async function load() {
      setLoading(true)
      setFetchError(null)
      try {
        const token = getToken()
        const res = await fetch(`${API_BASE}/api/fee-forecasting-report`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        })
        const json = await res.json()
        if (!res.ok) {
          setFetchError(json?.message ?? 'Failed to load report.')
          return
        }
        const payload = json?.data ?? json
        const rawForecasting = payload?.forecasting_array
        const forecastingArray: AssociateEntry[] = (Array.isArray(rawForecasting)
          ? rawForecasting
          : (rawForecasting && typeof rawForecasting === 'object' ? Object.values(rawForecasting) : []))
        // The API keys forecasting_array by associate user_id and relies on its
        // query's `ORDER BY last_name ASC` for ordering, but JS objects always
        // enumerate all-numeric keys in ascending numeric order regardless of
        // insertion order — so Object.values() above silently re-sorts
        // associates by id instead of last name. Re-sort by `name`
        // ("LastName, FirstName") here to restore the intended order.
        forecastingArray.sort((a, b) => String(a?.name ?? '').localeCompare(String(b?.name ?? '')))
        const gt = (typeof payload?.grand_total === 'number' && payload.grand_total > 0)
          ? payload.grand_total
          : forecastingArray.reduce((s: number, a: any) => s + (Number(a?.associate_total) || 0), 0)
        setAssociates(forecastingArray)
        setGrandTotal(gt)
      } catch {
        setFetchError('Unable to reach the server.')
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [])

  return (
    <div className="p-6 space-y-5">
      <div className="flex items-center gap-3">
        <div className="p-2 rounded-lg bg-blue-50">
          <TrendingUp size={18} className="text-blue-600" />
        </div>
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">Fee Forecasting Report</h2>
          <p className="text-[13px] text-slate-500 mt-0.5">Monthly fee forecasting breakdown with yearly totals</p>
        </div>
      </div>

      {fetchError && (
        <div className="flex items-center gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3">
          <p data-testid="fee-forecasting-report-error" className="text-[13px] text-red-700 flex-1">{fetchError}</p>
        </div>
      )}

      <FeeForcastingReportTable associates={associates} grandTotal={grandTotal} loading={loading} />
    </div>
  )
}
