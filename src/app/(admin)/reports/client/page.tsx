'use client'

import { useState, useEffect, useCallback } from 'react'
import { Search, X, Users, Download } from 'lucide-react'
import clsx from 'clsx'
import ClientReportTable, { type ClientReportGroup } from '@/components/reports/ClientReportTable'
import MonthPicker from '@/components/reports/MonthPicker'
import { API_BASE, getToken } from '@/lib/auth'
import { parseDMY, defaultReportDateRange } from '@/lib/date'

type Criteria = 'booking_date' | 'program_start'

interface FilterState {
  criteria: Criteria
  date_from: string
  date_to: string
}

const EMPTY_FILTERS: FilterState = {
  criteria: 'booking_date',
  ...defaultReportDateRange(),
}

const strip = (v: string | number | null | undefined) =>
  typeof v === 'number' ? v : parseFloat(String(v ?? '0').replace(/,/g, '')) || 0

// The API can emit the same client under more than one group entry (e.g. two client
// records sharing a display name) — merge those into a single group instead of
// showing the client twice. Every row the API returns is kept as-is, including a
// booking that appears once per associate assigned to it; the subtotal is the sum
// of exactly those visible rows, so it always matches what's on screen.
function mergeClientGroups(list: ClientReportGroup[]): ClientReportGroup[] {
  const byName = new Map<string, ClientReportGroup>()
  const merged: ClientReportGroup[] = []
  for (const group of list) {
    let existing = byName.get(group.name)
    if (!existing) {
      existing = { ...group, data: [] }
      byName.set(group.name, existing)
      merged.push(existing)
    }
    existing.data = [...existing.data, ...group.data]
  }

  for (const group of merged) {
    group.total_original_revenue = String(group.data.reduce((sum, row) => sum + strip(row.original_revenue), 0))
    group.total_current_revenue = String(group.data.reduce((sum, row) => sum + strip(row.current_revenue), 0))
  }

  // Show clients alphabetically regardless of the order the API returns them in.
  return merged.sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true })
  )
}

export default function ClientReportPage() {
  const [filters, setFilters] = useState<FilterState>(EMPTY_FILTERS)
  const [submitted, setSubmitted] = useState(false)
  const [loading, setLoading] = useState(false)
  const [groups, setGroups] = useState<ClientReportGroup[]>([])
  const [fetchError, setFetchError] = useState<string | null>(null)
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)

  function handleClear() {
    setFilters(EMPTY_FILTERS)
    setSubmitted(false)
    setGroups([])
    setFetchError(null)
  }

  const doFetch = useCallback(async (f: FilterState) => {
    setLoading(true)
    setFetchError(null)
    setSubmitted(true)

    try {
      const token = getToken()
      const params = new URLSearchParams()
      if (f.criteria === 'booking_date') {
        params.set('criteria', 'created_at')
      } else if (f.criteria === 'program_start') {
        params.set('criteria', 'start_date')
      }
      if (f.date_from) params.set('date_from', f.date_from)
      if (f.date_to)   params.set('date_to',   f.date_to)

      const res = await fetch(`${API_BASE}/api/client-report?${params.toString()}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      const data = await res.json()
      if (!res.ok) {
        setFetchError(data?.message ?? 'Failed to load report.')
        return
      }

      const clientData: Record<string, Record<string, unknown>> =
        data?.data?.client_data ?? data?.client_data ?? {}

      const parsed: ClientReportGroup[] = Object.values(clientData).map((group: Record<string, unknown>) => ({
        name: String(group.name ?? ''),
        total_original_revenue: String(group.total_original_revenue ?? ''),
        total_current_revenue:  String(group.total_current_revenue  ?? ''),
        data: ((group.data as Record<string, unknown>[]) ?? []).map(r => ({
          booking_id:             String(r.id ?? ''),
          booking_date:           parseDMY(String(r.added_on ?? '')),
          property:               String(r.property ?? ''),
          client:                 String(r.client ?? ''),
          start_date:             parseDMY(String(r.start_date ?? '')),
          end_date:               parseDMY(String(r.end_date ?? '')),
          original_quantity:      strip(r.original_quantity as string | number),
          original_revenue:       strip((r.original_revenue_plain ?? r.original_revenue) as string | number),
          placement_fee_pct:      strip(r.percent_fee as string | number),
          total_fee:              strip(r.program_fee as string | number),
          current_quantity:       strip(r.current_quantity as string | number),
          current_revenue:        strip((r.current_revenue_plain ?? r.current_revenue) as string | number),
          fee_received:           strip(r.fee_received as string | number),
          fee_received_date:      String(r.fee_received_date ?? ''),
          associate_fee:          strip((r.raw_associate_fee ?? r.associate_fee) as string | number),
          associate_fee_received: strip((r.raw_associate_fee_received ?? r.associate_fee_received) as string | number),
          leadership_fee:         strip(r.leadership_fee as string | number),
          team_percentage:        strip(r.team_percentage as string | number),
          balance_due:            strip((r.raw_balance_due ?? r.balance_due) as string | number),
          ar_status:              String(r.ar_status ?? ''),
        })),
      }))
      setGroups(mergeClientGroups(parsed))
    } catch {
      setFetchError('Unable to reach the server.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { doFetch(EMPTY_FILTERS) }, [doFetch])

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    doFetch(filters)
  }

  async function handleExport() {
    setExporting(true)
    setExportError(null)
    try {
      const token = getToken()
      const params = new URLSearchParams()
      if (filters.criteria === 'booking_date') {
        params.set('criteria', 'created_at')
      } else if (filters.criteria === 'program_start') {
        params.set('criteria', 'start_date')
      }
      if (filters.date_from) params.set('date_from', filters.date_from)
      if (filters.date_to)   params.set('date_to',   filters.date_to)

      const res = await fetch(`${API_BASE}/api/client-report/download?${params.toString()}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
       const data = await res.json()
      if (!res.ok) {
        setExportError(data?.message ?? 'Failed to export report.')
        return
      }

      const fileUrl = typeof data === 'string' ? data : data?.url
      if (!fileUrl) {
        setExportError('Export succeeded but no file URL was returned.')
        return
      }
      window.open(fileUrl, '_blank', 'noopener,noreferrer')

      
    } catch {
      setFetchError('Export failed. Unable to reach the server.')
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="p-6 space-y-5">
      {/* Header */}
      <div className="flex items-center gap-3">
        <div className="p-2 rounded-lg bg-blue-50">
          <Users size={18} className="text-blue-600" />
        </div>
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">Client Report</h2>
          <p className="text-[13px] text-slate-500 mt-0.5">Filter and view client booking data by criteria</p>
        </div>
      </div>

      {/* Filter Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-xl shadow-sm border border-slate-200/60 p-5 space-y-5"
      >
        <p className="text-[12px] font-semibold uppercase tracking-widest text-slate-400">Filter Criteria</p>

        {/* Criteria radio group */}
        <div className="flex flex-wrap items-center gap-3">
          <label className="text-[13px] font-medium text-slate-700 shrink-0">Search By</label>
          <div className="flex items-center gap-3">
            {([
              { value: 'booking_date',  label: 'Booking Date' },
              { value: 'program_start', label: 'Program Start Date' },
            ] as { value: Criteria; label: string }[]).map(opt => (
              <label
                key={opt.value}
                className={clsx(
                  'flex items-center gap-2 cursor-pointer px-4 py-2.5 rounded-lg border text-[13px] font-medium transition-all select-none',
                  filters.criteria === opt.value
                    ? 'border-blue-400 bg-blue-50 text-blue-700 ring-2 ring-blue-100'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
                )}
              >
                <input
                  type="radio"
                  name="criteria"
                  data-testid={`client-report-criteria-${opt.value}`}
                  value={opt.value}
                  checked={filters.criteria === opt.value}
                  onChange={() => setFilters(f => ({ ...f, criteria: opt.value, date_from: '', date_to: '' }))}
                  className="accent-blue-600"
                />
                {opt.label}
              </label>
            ))}
          </div>
        </div>

        {/* Date range */}
        <div className="flex flex-wrap gap-4 items-end">
          <div className="flex flex-col gap-1.5">
            <label className="text-[12px] font-medium text-slate-600">Date From</label>
            <MonthPicker
              mode="start"
              testId="client-report-date_from"
              value={filters.date_from}
              onChange={v => setFilters(f => ({ ...f, date_from: v, date_to: f.date_to && v && f.date_to < v ? '' : f.date_to }))}
              placeholder="Start month"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-[12px] font-medium text-slate-600">Date To</label>
            <MonthPicker
              mode="end"
              testId="client-report-date_to"
              value={filters.date_to}
              onChange={v => setFilters(f => ({ ...f, date_to: v }))}
              placeholder="End month"
              minDate={filters.date_from || undefined}
            />
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-3 pt-1">
          <button
            type="submit"
            data-testid="client-report-submit"
            disabled={loading}
            className="flex items-center gap-2 px-5 h-9 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white text-[13px] font-semibold rounded-lg transition-colors"
          >
            {loading ? (
              <span className="w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
            ) : (
              <Search size={13} />
            )}
            {loading ? 'Loading…' : 'Submit'}
          </button>
          <button
            type="button"
            data-testid="client-report-clear"
            onClick={handleClear}
            className="flex items-center gap-2 px-4 h-9 border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-[13px] font-medium rounded-lg transition-colors"
          >
            <X size={13} />
            Clear
          </button>
          <button
            type="button"
            data-testid="client-report-export"
            onClick={handleExport}
            disabled={exporting || loading}
            className="ml-auto flex items-center gap-2 px-4 h-9 border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-40 disabled:cursor-not-allowed text-emerald-700 text-[13px] font-medium rounded-lg transition-colors"
          >
            {exporting ? (
              <span className="w-3.5 h-3.5 border-2 border-emerald-400/40 border-t-emerald-600 rounded-full animate-spin" />
            ) : (
              <Download size={13} />
            )}
            {exporting ? 'Exporting…' : 'Export'}
          </button>
        </div>
      </form>

      {/* Error */}
      {fetchError && (
        <div className="flex items-center gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3">
          <p data-testid="client-report-error" className="text-[13px] text-red-700 flex-1">{fetchError}</p>
        </div>
      )}

      {exportError && (
        <div className="flex items-center gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3">
          <p data-testid="booking-report-export-error" className="text-[13px] text-red-700 flex-1">{exportError}</p>
        </div>
      )}

      {/* Results */}
      {submitted && (
        <ClientReportTable groups={groups} loading={loading} />
      )}
    </div>
  )
}
