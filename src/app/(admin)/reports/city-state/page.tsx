'use client'

import { useState, useEffect, useCallback } from 'react'
import { Search, X, MapPin, Download } from 'lucide-react'
import clsx from 'clsx'
import CityStateReportTable, { type CityGroup, type CityStateReportRow } from '@/components/reports/CityStateReportTable'
import MonthPicker from '@/components/reports/MonthPicker'
import { API_BASE, getToken } from '@/lib/auth'
import { defaultReportDateRange } from '@/lib/date'
import { isSafeDownloadUrl } from '@/lib/url'

type Criteria   = 'booking_date' | 'program_start'
type ReportType = 'city' | 'state'

interface FilterState {
  criteria: Criteria
  date_from: string
  date_to: string
  report_type: ReportType
  city: string
  state: string
}

interface DropdownOption {
  id: number | string
  name: string
  code?: string
}

const EMPTY_FILTERS: FilterState = {
  criteria: 'booking_date',
  ...defaultReportDateRange(),
  report_type: 'city',
  city: '',
  state: '',
}

function authHeaders(): Record<string, string> {
  const token = getToken()
  return token ? { Authorization: `Bearer ${token}` } : {}
}

export default function CityStateReportPage() {
  const [filters, setFilters]       = useState<FilterState>(EMPTY_FILTERS)
  const [submitted, setSubmitted]   = useState(false)
  const [loading, setLoading]       = useState(false)
  const [cityGroups, setCityGroups] = useState<CityGroup[]>([])
  const [rows, setRows]             = useState<CityStateReportRow[]>([])
  const [fetchError, setFetchError] = useState<string | null>(null)
  const [exporting, setExporting]   = useState(false)

  const [cities, setCities]         = useState<DropdownOption[]>([])
  const [states, setStates]         = useState<DropdownOption[]>([])
  const [metaLoading, setMetaLoading] = useState(false)

  const fetchMeta = useCallback(async () => {
    setMetaLoading(true)
    try {
      const headers = authHeaders()
      const [citiesRes, statesRes] = await Promise.all([
        fetch(`${API_BASE}/api/brand-properties/cities`, { headers }),
        fetch(`${API_BASE}/api/states`, { headers }),
      ])

      if (citiesRes.ok) {
        const d = await citiesRes.json()
        // Handle: array | { cities } | { data: [...] } | { data: { cities } }
        const raw: unknown[] = Array.isArray(d)
          ? d
          : Array.isArray(d.cities)       ? d.cities
          : Array.isArray(d.data)         ? d.data
          : Array.isArray(d.data?.cities) ? d.data.cities
          : Array.isArray(d.results)      ? d.results
          : []
        setCities(raw.map((item: unknown) => {
          const o = item as Record<string, unknown>
          return {
            id:   (o.id ?? o) as number | string,
            name: (o.city ?? o.city_name ?? o.name ?? String(o.id ?? o)) as string,
          }
        }))
      }

      if (statesRes.ok) {
        const d = await statesRes.json()
        // Handle: array | { states } | { data: [...] } | { data: { states } }
        const raw: unknown[] = Array.isArray(d)
          ? d
          : Array.isArray(d.states)       ? d.states
          : Array.isArray(d.data)         ? d.data
          : Array.isArray(d.data?.states) ? d.data.states
          : Array.isArray(d.results)      ? d.results
          : []
        setStates(raw.map((item: unknown) => {
          const o = item as Record<string, unknown>
          return {
            id:   (o.id ?? o) as number | string,
            name: (o.state ?? o.state_name ?? o.name ?? String(o.id ?? o)) as string,
            code: (o.code ?? o.state_code ?? o.abbreviation ?? o.abbr ?? o.short_name ?? '') as string,
          }
        }))
      }
    } catch (err) {
      console.error('Failed to load city/state options:', err)
    } finally {
      setMetaLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchMeta()
  }, [fetchMeta])

  const doFetch = useCallback(async (f: FilterState) => {
    setLoading(true)
    setFetchError(null)
    setSubmitted(true)
    setCityGroups([])
    setRows([])

    try {
      const params = new URLSearchParams()
      params.set('criteria', f.criteria === 'booking_date' ? 'created_at' : 'start_date')
      if (f.date_from) params.set('date_from', f.date_from)
      if (f.date_to)   params.set('date_to',   f.date_to)
      params.set('report_type', f.report_type)
      if (f.city)      params.set('city',       f.city)
      if (f.state)     params.set('state',     f.state)

      const res = await fetch(`${API_BASE}/api/city-report?${params.toString()}`, {
        headers: authHeaders(),
      })
      const json = await res.json()
      if (!res.ok) {
        setFetchError(json?.message ?? 'Failed to load report.')
        return
      }

      // Shape 1: { data: { city_data: [...] } }
      if (Array.isArray(json?.data?.city_data)) {
        setCityGroups(json.data.city_data)
        return
      }
      // Shape 2: { city_data: [...] }
      if (Array.isArray(json?.city_data)) {
        setCityGroups(json.city_data)
        return
      }
      // Shape 3: { data: [...] } where items are city groups (have a `data` array child)
      const dataArr = Array.isArray(json?.data) ? json.data : null
      if (dataArr && dataArr.length > 0 && Array.isArray(dataArr[0]?.data)) {
        setCityGroups(dataArr)
        return
      }
      // Shape 4: top-level array of city groups
      if (Array.isArray(json) && json.length > 0 && Array.isArray(json[0]?.data)) {
        setCityGroups(json)
        return
      }

      // Fallback: flat rows
      const raw = dataArr ?? (Array.isArray(json) ? json : (json.rows ?? json.results ?? json.bookings ?? json.records ?? []))
      setRows(Array.isArray(raw) ? raw : [])
    } catch {
      setFetchError('Unable to reach the server.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { doFetch(EMPTY_FILTERS) }, [doFetch])

  function handleClear() {
    setFilters(EMPTY_FILTERS)
    setSubmitted(false)
    setCityGroups([])
    setRows([])
    setFetchError(null)
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    doFetch(filters)
  }

  async function handleExport() {
    setExporting(true)
    try {
      const token = getToken()
      const params = new URLSearchParams()
      if (filters.criteria === 'booking_date') {
        params.set('criteria', 'created_at')
      } else {
        params.set('criteria', 'start_date')
      }
      if (filters.date_from)    params.set('date_from',   filters.date_from)
      if (filters.date_to)      params.set('date_to',     filters.date_to)
      params.set('report_type', filters.report_type)
      if (filters.city)         params.set('city',         filters.city)
      if (filters.state)        params.set('state',       filters.state)

      const res = await fetch(`${API_BASE}/api/city-report/download?${params.toString()}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })

      const json = await res.json().catch(() => null)

      if (!res.ok) {
        setFetchError(json?.message ?? 'Export failed.')
        return
      }

      const fileUrl: string = json?.url ?? json?.data?.url ?? json?.data ?? json
      if (typeof fileUrl !== 'string' || !fileUrl || !isSafeDownloadUrl(fileUrl)) {
        setFetchError('Export failed: no file URL returned.')
        return
      }

      const filename = fileUrl.split('/').pop() ?? `city-report-${filters.date_from}-${filters.date_to}.xlsx`
      const a = document.createElement('a')
      a.href = fileUrl
      a.download = filename
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
    } catch {
      setFetchError('Export failed. Unable to reach the server.')
    } finally {
      setExporting(false)
    }
  }

  const selectClass = clsx(
    'h-9 px-3 text-[13px] bg-slate-50 border border-slate-200 rounded-lg',
    'focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-300 transition-all',
    'disabled:opacity-50'
  )

  return (
    <div className="p-6 space-y-5">
      {/* Header */}
      <div className="flex items-center gap-3">
        <div className="p-2 rounded-lg bg-blue-50">
          <MapPin size={18} className="text-blue-600" />
        </div>
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">City / State Report</h2>
          <p className="text-[13px] text-slate-500 mt-0.5">Filter and view booking data by city or state</p>
        </div>
      </div>

      {/* Filter Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-xl shadow-sm border border-slate-200/60 p-5 space-y-5"
      >
        <p className="text-[12px] font-semibold uppercase tracking-widest text-slate-400">Filter Criteria</p>

        {/* Date criteria radio */}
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
                  data-testid={`city-state-report-criteria-${opt.value}`}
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
              testId="city-state-report-date_from"
              value={filters.date_from}
              onChange={v => setFilters(f => ({ ...f, date_from: v, date_to: f.date_to && v && f.date_to < v ? '' : f.date_to }))}
              placeholder="Start month"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-[12px] font-medium text-slate-600">Date To</label>
            <MonthPicker
              mode="end"
              testId="city-state-report-date_to"
              value={filters.date_to}
              onChange={v => setFilters(f => ({ ...f, date_to: v }))}
              placeholder="End month"
              minDate={filters.date_from || undefined}
            />
          </div>
        </div>

        {/* Report type radio + conditional dropdown */}
        <div className="flex flex-wrap items-end gap-4">
          <div className="flex flex-col gap-2">
            <label className="text-[12px] font-medium text-slate-600">Report Type</label>
            <div className="flex items-center gap-3">
              {([
                { value: 'city',  label: 'City' },
                { value: 'state', label: 'State' },
              ] as { value: ReportType; label: string }[]).map(opt => (
                <label
                  key={opt.value}
                  className={clsx(
                    'flex items-center gap-2 cursor-pointer px-4 py-2.5 rounded-lg border text-[13px] font-medium transition-all select-none',
                    filters.report_type === opt.value
                      ? 'border-blue-400 bg-blue-50 text-blue-700 ring-2 ring-blue-100'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
                  )}
                >
                  <input
                    type="radio"
                    name="report_type"
                    data-testid={`city-state-report-report_type-${opt.value}`}
                    value={opt.value}
                    checked={filters.report_type === opt.value}
                    onChange={() => setFilters(f => ({ ...f, report_type: opt.value, city: '', state: '' }))}
                    className="accent-blue-600"
                  />
                  {opt.label}
                </label>
              ))}
            </div>
          </div>

          {/* City dropdown */}
          {filters.report_type === 'city' && (
            <div className="flex flex-col gap-1.5">
              <label className="text-[12px] font-medium text-slate-600">City</label>
              <select
                data-testid="city-state-report-city"
                value={filters.city}
                onChange={e => setFilters(f => ({ ...f, city: e.target.value }))}
                disabled={metaLoading}
                className={selectClass}
                style={{ minWidth: '200px' }}
              >
                <option value="">All Cities</option>
                {cities.map(c => (
                  <option key={c.id} value={c.name}>{c.name}</option>
                ))}
              </select>
            </div>
          )}

          {/* State dropdown */}
          {filters.report_type === 'state' && (
            <div className="flex flex-col gap-1.5">
              <label className="text-[12px] font-medium text-slate-600">State</label>
              <select
                data-testid="city-state-report-state"
                value={filters.state}
                onChange={e => setFilters(f => ({ ...f, state: e.target.value }))}
                disabled={metaLoading}
                className={selectClass}
                style={{ minWidth: '200px' }}
              >
                <option value="">All States</option>
                {states.map(s => (
                  <option key={s.id} value={s.code || s.name}>{s.name}</option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="flex items-center gap-3 pt-1">
          <button
            type="submit"
            data-testid="city-state-report-submit"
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
            data-testid="city-state-report-clear"
            onClick={handleClear}
            className="flex items-center gap-2 px-4 h-9 border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-[13px] font-medium rounded-lg transition-colors"
          >
            <X size={13} />
            Clear
          </button>
          <button
            type="button"
            data-testid="city-state-report-export"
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
          <p data-testid="city-state-report-error" className="text-[13px] text-red-700 flex-1">{fetchError}</p>
        </div>
      )}

      {/* Results */}
      {submitted && (
        <CityStateReportTable
          cityGroups={cityGroups.length > 0 ? cityGroups : undefined}
          rows={rows}
          loading={loading}
          reportType={filters.report_type}
        />
      )}
    </div>
  )
}
