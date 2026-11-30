'use client'

import { useState, useEffect, useCallback } from 'react'
import { Search, X, BarChart2, ShieldOff, Download } from 'lucide-react'
import clsx from 'clsx'
import BookingReportTable, { type BookingReportRow } from '@/components/reports/BookingReportTable'
import MonthPicker from '@/components/reports/MonthPicker'
import { API_BASE, getToken } from '@/lib/auth'
import { useModulePermissions } from '@/hooks/usePermission'
import { parseDMY, defaultReportDateRange } from '@/lib/date'

type Criteria = 'booking_date' | 'program_start' | 'booking_id'

interface FilterState {
  criteria: Criteria
  date_from: string
  date_to: string
  booking_id: string
}

const EMPTY_FILTERS: FilterState = {
  criteria: 'booking_date',
  ...defaultReportDateRange(),
  booking_id: '',
}

// The API can emit the same booking more than once within a region (e.g. when a
// grouped response merges overlapping source queries), which otherwise renders as
// duplicate rows. Keep the first occurrence per booking *per associate* within its
// region — a booking legitimately appears once per associate when its revenue is
// split between them (e.g. two associates each owed their own share of booking
// 004603), so the key must include the associate or those rows collapse into one
// and half the payout silently disappears from the table and its subtotal.
function dedupeRows(list: BookingReportRow[]): BookingReportRow[] {
  const seen = new Set<string>()
  const out: BookingReportRow[] = []
  for (const row of list) {
    const key = `${row.region}:${row.booking_id}:${row.associate_id ?? row.revenue_associate ?? ''}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push(row)
  }
  return out
}

export default function BookingReportPage() {
  const { canView } = useModulePermissions('booking-report')
  const [filters, setFilters] = useState<FilterState>(EMPTY_FILTERS)
  const [submitted, setSubmitted] = useState(false)
  const [loading, setLoading] = useState(false)
  const [rows, setRows] = useState<BookingReportRow[]>([])
  const [fetchError, setFetchError] = useState<string | null>(null)
  const [exportLoading, setExportLoading] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)

  function handleClear() {
    setFilters(EMPTY_FILTERS)
    setSubmitted(false)
    setRows([])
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
      } else if (f.criteria === 'booking_id') {
        params.set('criteria', 'booking_id')
      }

      if (f.criteria === 'booking_id' && f.booking_id) {
        params.set('booking_id', f.booking_id)
      } else {
        if (f.date_from) params.set('date_from', f.date_from)
        if (f.date_to) params.set('date_to', f.date_to)
      }

      const res = await fetch(`${API_BASE}/api/booking-report?${params.toString()}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      const data = await res.json()
      if (!res.ok) {
        setFetchError(data?.message ?? 'Failed to load report.')
        return
      }

      // Support { us_bookings: [], international_bookings: [] } shape
      if (data.us_bookings !== undefined || data.international_bookings !== undefined) {
        const us: BookingReportRow[] = (data.us_bookings ?? []).map((r: BookingReportRow) => ({ ...r, region: 'us' as const }))
        const intl: BookingReportRow[] = (data.international_bookings ?? []).map((r: BookingReportRow) => ({ ...r, region: 'international' as const }))
        setRows(dedupeRows([...us, ...intl]))
        return
      }

      // Support { us: [], international: [] } shape
      if (data.us !== undefined || data.international !== undefined) {
        const us: BookingReportRow[] = (data.us ?? []).map((r: BookingReportRow) => ({ ...r, region: 'us' as const }))
        const intl: BookingReportRow[] = (data.international ?? []).map((r: BookingReportRow) => ({ ...r, region: 'international' as const }))
        setRows(dedupeRows([...us, ...intl]))
        return
      }

      // Shape: { data: { event_us_data: [...], event_international_data: [...] }, message }
      if (data.data?.event_us_data !== undefined || data.data?.event_international_data !== undefined) {
        const strip = (v: string | number | null | undefined) =>
          parseFloat(String(v ?? '0').replace(/,/g, '')) || 0

        const mapGroup = (group: any, region: 'us' | 'international'): BookingReportRow[] =>
          (group.data ?? []).map((r: any): BookingReportRow => ({
            booking_id: r.id,
            associate_id: r.associate_id,
            booking_date: parseDMY(r.added_on),
            property: r.property,
            client: r.client,
            start_date: parseDMY(r.start_date),
            end_date: parseDMY(r.end_date),
            original_quantity: strip(r.original_quantity),
            original_revenue: r.raw_original_revenue ?? strip(r.original_revenue),
            placement_fee_pct: strip(r.percent_fee),
            total_fee: strip(r.program_fee),
            current_quantity: strip(r.current_quantity),
            current_revenue: r.raw_current_revenue ?? strip(r.current_revenue),
            total_fee_received: strip(r.fee_received),
            fee_received_date: parseDMY(r.fee_received_date),
            leadership_fee: strip(r.leadership_fee),
            team_pct: strip(r.team_percentage),
            revenue_associate: group.name,
            associate_revenue: r.raw_associate_revenue ?? strip(r.associate_revenue),
            associate_fee: strip(r.associate_fee),
            associate_fee_received: strip(r.associate_fee_received),
            balance_due: r.raw_balance_due ?? strip(r.balance_due),
            ar_status: r.ar_status,
            booking_status: Number(r.booking_status ?? 0),
            region,
          }))

        const us = (data.data.event_us_data ?? []).flatMap((g: any) => mapGroup(g, 'us'))
        const intl = (data.data.event_international_data ?? []).flatMap((g: any) => mapGroup(g, 'international'))
        setRows(dedupeRows([...us, ...intl]))
        return
      }

      // Flat array — rows already carry a `region` field
      const raw = Array.isArray(data) ? data : (data.rows ?? [])
      const list: BookingReportRow[] = Array.isArray(raw) ? raw : []
      setRows(dedupeRows(list))
    } catch {
      setFetchError('Unable to reach the server.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { doFetch(EMPTY_FILTERS) }, [doFetch])

  async function handleExport() {
    setExportLoading(true)
    setExportError(null)

    try {
      const token = getToken()
      const params = new URLSearchParams()
      if (filters.criteria === 'booking_date') {
        params.set('criteria', 'created_at')
      } else if (filters.criteria === 'program_start') {
        params.set('criteria', 'start_date')
      } else if (filters.criteria === 'booking_id') {
        params.set('criteria', 'booking_id')
      }

      if (filters.criteria === 'booking_id' && filters.booking_id) {
        params.set('booking_id', filters.booking_id)
      } else {
        if (filters.date_from) params.set('start_date', filters.date_from)
        if (filters.date_to) params.set('end_date', filters.date_to)
      }

      const res = await fetch(`${API_BASE}/api/booking-report/export?${params.toString()}`, {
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
      setExportError('Unable to reach the server.')
    } finally {
      setExportLoading(false)
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    doFetch(filters)
  }

  const usRows = rows.filter(r => r.region === 'us')
  const intlRows = rows.filter(r => r.region === 'international')

  if (!canView) {
    return (
      <div className="p-6 flex flex-col items-center justify-center min-h-[40vh] text-center gap-3">
        <ShieldOff size={32} className="text-slate-300" />
        <p className="text-[15px] font-semibold text-slate-700">Access Denied</p>
        <p className="text-[13px] text-slate-400">You don&apos;t have permission to view the Booking Report.</p>
      </div>
    )
  }

  return (
    <div className="p-6 space-y-5">
      {/* Header */}
      <div className="flex items-center gap-3">
        <div className="p-2 rounded-lg bg-blue-50">
          <BarChart2 size={18} className="text-blue-600" />
        </div>
        <div>
          <h2 className="text-base font-bold text-slate-900 tracking-tight">Booking Report</h2>
          <p className="text-[13px] text-slate-500 mt-0.5">Filter and view booking data by criteria</p>
        </div>
      </div>

      {/* Filter Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-xl shadow-sm border border-slate-200/60 p-5 space-y-4"
      >
        <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-400">Filter Criteria</p>

        {/* Row 1 — Search By */}
        <div>
          <label className="block text-[12px] font-medium text-slate-600 mb-2">Search By</label>
          <div className="flex items-center gap-2">
            {([
              { value: 'booking_date',  label: 'Booking Date'  },
              { value: 'program_start', label: 'Program Start' },
              { value: 'booking_id',    label: 'Booking ID'    },
            ] as { value: Criteria; label: string }[]).map(opt => (
              <label
                key={opt.value}
                className={clsx(
                  'flex items-center gap-2 cursor-pointer px-4 py-2 rounded-lg border text-[13px] font-medium transition-all select-none',
                  filters.criteria === opt.value
                    ? 'border-blue-400 bg-blue-50 text-blue-700 ring-2 ring-blue-100'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
                )}
              >
                <input
                  type="radio"
                  name="criteria"
                  data-testid={`booking-report-criteria-${opt.value}`}
                  value={opt.value}
                  checked={filters.criteria === opt.value}
                  onChange={() => setFilters(f => ({ ...f, criteria: opt.value, date_from: '', date_to: '', booking_id: '' }))}
                  className="accent-blue-600"
                />
                {opt.label}
              </label>
            ))}
          </div>
        </div>

        {/* Row 2 — Conditional inputs */}
        <div className="grid grid-cols-12 gap-4 items-end">
          {filters.criteria === 'booking_id' ? (
            <div className="col-span-4">
              <label className="block text-[12px] font-medium text-slate-600 mb-1.5">Booking ID</label>
              <input
                type="text"
                data-testid="booking-report-booking_id"
                maxLength={50}
                placeholder="e.g. BK-001"
                value={filters.booking_id}
                onChange={e => setFilters(f => ({ ...f, booking_id: e.target.value }))}
                className="w-full h-9 px-3 text-[13px] bg-slate-50 border border-slate-200 rounded-lg placeholder-slate-400
                  focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-300 transition-all"
              />
            </div>
          ) : (
            <>
              <div className="col-span-3">
                <label className="block text-[12px] font-medium text-slate-600 mb-1.5">From</label>
                <MonthPicker
                  mode="start"
                  testId="booking-report-date_from"
                  value={filters.date_from}
                  onChange={v => setFilters(f => ({ ...f, date_from: v, date_to: f.date_to && v && f.date_to < v ? '' : f.date_to }))}
                  placeholder="Start month"
                />
              </div>
              <div className="col-span-3">
                <label className="block text-[12px] font-medium text-slate-600 mb-1.5">To</label>
                <MonthPicker
                  mode="end"
                  testId="booking-report-date_to"
                  value={filters.date_to}
                  onChange={v => setFilters(f => ({ ...f, date_to: v }))}
                  placeholder="End month"
                  minDate={filters.date_from || undefined}
                />
              </div>
            </>
          )}

          {/* Actions inline with inputs */}
          <div className="col-span-12 flex items-center gap-2 pt-1 border-t border-slate-100">
            <button
              type="submit"
              data-testid="booking-report-submit"
              disabled={loading}
              className="flex items-center gap-2 px-5 h-9 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-[13px] font-semibold rounded-lg transition-colors"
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
              data-testid="booking-report-clear"
              onClick={handleClear}
              className="flex items-center gap-2 px-4 h-9 border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-[13px] font-medium rounded-lg transition-colors"
            >
              <X size={13} />
              Clear
            </button>
            <button
              type="button"
              data-testid="booking-report-export"
              onClick={handleExport}
              disabled={!submitted || rows.length === 0 || loading || exportLoading}
              className="ml-auto flex items-center gap-2 px-4 h-9 border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-40 disabled:cursor-not-allowed text-emerald-700 text-[13px] font-medium rounded-lg transition-colors"
            >
              {exportLoading ? (
                <span className="w-3.5 h-3.5 border-2 border-emerald-700/30 border-t-emerald-700 rounded-full animate-spin" />
              ) : (
                <Download size={13} />
              )}
              {exportLoading ? 'Exporting…' : 'Export'}
            </button>
          </div>
        </div>
      </form>

      {/* Error */}
      {fetchError && (
        <div className="flex items-center gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3">
          <p data-testid="booking-report-error" className="text-[13px] text-red-700 flex-1">{fetchError}</p>
        </div>
      )}
      {exportError && (
        <div className="flex items-center gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3">
          <p data-testid="booking-report-export-error" className="text-[13px] text-red-700 flex-1">{exportError}</p>
        </div>
      )}

      {/* Results */}
      {submitted && (
        <BookingReportTable usRows={usRows} intlRows={intlRows} loading={loading} />
      )}
    </div>
  )
}
