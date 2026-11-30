'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Search, X, Users, Download } from 'lucide-react'
import clsx from 'clsx'
import MonthPicker from '@/components/reports/MonthPicker'
import { REPORT_SCROLL_BOX, REPORT_STICKY_HEAD } from '@/components/reports/reportFormat'
import { API_BASE, getToken } from '@/lib/auth'
import { isSafeDownloadUrl } from '@/lib/url'
import { defaultReportDateRange } from '@/lib/date'

// ─── Types ────────────────────────────────────────────────────────────────────

interface Country { id: number; country_name: string; iso_code?: string }
interface Associate { id: number; name: string }

interface AccountReportRow {
  id: number
  account_name: string
  associates: string | string[]
  status: string
  last_updated: string
}

interface FilterState {
  city: string
  state: string
  country_id: string
  date_from: string
  date_to: string
  status_active: boolean
  status_prospect: boolean
  status_definite: boolean
  org_type: string
  associate_ids: number[]
}

const EMPTY_FILTERS: FilterState = {
  city: '',
  state: '',
  country_id: '',
  ...defaultReportDateRange(),
  status_active: true,
  status_prospect: false,
  status_definite: false,
  org_type: '',
  associate_ids: [],
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtDate(d?: string | null) {
  if (!d) return '—'
  return new Date(d).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
}

function statusStyle(s: string) {
  const lower = (s ?? '').toLowerCase()
  if (lower === 'active')   return 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
  if (lower === 'prospect') return 'bg-pink-50 text-pink-700 ring-1 ring-pink-200'
  if (lower === 'definite') return 'bg-blue-50 text-blue-700 ring-1 ring-blue-200'
  return 'bg-slate-50 text-slate-600 ring-1 ring-slate-200'
}

function authHeaders(): HeadersInit {
  const token = getToken()
  return token ? { Authorization: `Bearer ${token}` } : {}
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function AccountReportPage() {
  const [filters, setFilters] = useState<FilterState>(EMPTY_FILTERS)
  const [submitted, setSubmitted] = useState(false)
  const [loading, setLoading] = useState(false)
  const [rows, setRows] = useState<AccountReportRow[]>([])
  const [fetchError, setFetchError] = useState<string | null>(null)
  const [exporting, setExporting] = useState(false)

  // Dropdown data
  const [countries, setCountries] = useState<Country[]>([])
  const [orgTypes, setOrgTypes] = useState<string[]>([])
  const [associates, setAssociates] = useState<Associate[]>([])
  const [metaLoading, setMetaLoading] = useState(true)

  // Associate search
  const [assocSearch, setAssocSearch] = useState('')
  const assocSearchRef = useRef<HTMLInputElement>(null)

  // ── Fetch lookup data on mount ─────────────────────────────────────────────
  const fetchMeta = useCallback(async () => {
    setMetaLoading(true)
    try {
      const headers = authHeaders()
      const [countriesRes, usersRes, orgTypesRes] = await Promise.all([
        fetch(`${API_BASE}/api/countries`, { headers }),
        fetch(`${API_BASE}/api/users?role=associate`, { headers }),
        fetch(`${API_BASE}/api/leads/organization-type-list`, { headers }),
      ])

      if (countriesRes.ok) {
        const d = await countriesRes.json()
        const list: Country[] = Array.isArray(d) ? d : (d.countries ?? d.data ?? [])
        setCountries(list)
      }

      let loadedAssociates: Associate[] = []
      if (usersRes.ok) {
        const d = await usersRes.json()
        const list = Array.isArray(d) ? d : (d.users ?? d.data ?? [])
        loadedAssociates = list.map((u: { id: number; name?: string; full_name?: string; first_name?: string; last_name?: string }) => ({
          id: u.id,
          name: (u.name ?? u.full_name ?? [u.first_name, u.last_name].filter(Boolean).join(' ')) || `User ${u.id}`,
        }))
        setAssociates(loadedAssociates)
      }

      // Auto-submit with Active checked and all associates selected
      const initialFilters: FilterState = {
        ...EMPTY_FILTERS,
        associate_ids: loadedAssociates.map(a => a.id),
      }
      setFilters(initialFilters)
      doSearch(initialFilters)

      if (orgTypesRes.ok) {
        const d = await orgTypesRes.json()
        const raw: unknown[] = Array.isArray(d) ? d : (d.data ?? d.types ?? [])
        setOrgTypes(
          raw.map(item =>
            typeof item === 'string'
              ? item
              : ((item as Record<string, unknown>).name ??
                 (item as Record<string, unknown>).title ??
                 (item as Record<string, unknown>).type ?? '') as string
          ).filter(Boolean)
        )
      }
    } catch {
      // non-fatal
    } finally {
      setMetaLoading(false)
    }
  }, [])

  useEffect(() => { fetchMeta() }, [fetchMeta])

  // ── Associate selection helpers ────────────────────────────────────────────
  const visibleAssociates = assocSearch
    ? associates.filter(a => a.name.toLowerCase().includes(assocSearch.toLowerCase()))
    : associates

  const allChecked = associates.length > 0 && associates.every(a => filters.associate_ids.includes(a.id))
  const someChecked = associates.some(a => filters.associate_ids.includes(a.id))

  function toggleAssociate(id: number) {
    setFilters(f => ({
      ...f,
      associate_ids: f.associate_ids.includes(id)
        ? f.associate_ids.filter(x => x !== id)
        : [...f.associate_ids, id],
    }))
  }

  function checkAll() {
    setFilters(f => ({ ...f, associate_ids: associates.map(a => a.id) }))
  }

  function uncheckAll() {
    setFilters(f => ({ ...f, associate_ids: [] }))
  }

  // ── Form actions ───────────────────────────────────────────────────────────
  function handleClear() {
    const cleared = { ...EMPTY_FILTERS, associate_ids: associates.map(a => a.id) }
    setFilters(cleared)
    setAssocSearch('')
    setSubmitted(false)
    setRows([])
    setFetchError(null)
  }

  async function doSearch(f: FilterState) {
    setLoading(true)
    setFetchError(null)
    setSubmitted(true)

    try {
      const statuses: string[] = []
      if (f.status_active)   statuses.push('active')
      if (f.status_prospect) statuses.push('prospect')
      if (f.status_definite) statuses.push('definite')

      const body: Record<string, unknown> = {}
      if (f.city)                body.city           = f.city
      if (f.state)               body.state          = f.state
      if (f.country_id)          body.country_id     = f.country_id
      if (f.date_from)           body.date_from      = f.date_from
      if (f.date_to)             body.date_to        = f.date_to
      if (f.org_type)            body.org_type       = f.org_type
      if (statuses.length)       body.statuses       = statuses
      if (f.associate_ids.length) body.associate_ids = f.associate_ids

      const res = await fetch(`${API_BASE}/api/lead-report/search-account`, {
        method: 'POST',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await res.json()
      if (!res.ok) {
        setFetchError(data?.message ?? 'Failed to load report.')
        return
      }
      const rawList: Record<string, unknown>[] = Array.isArray(data)
        ? data
        : (data.data ?? data.rows ?? data.accounts ?? [])
      const list: AccountReportRow[] = rawList.map(r => ({
        id:           (r.id        ?? r.leadID      ?? r.lead_id)       as number,
        account_name: (r.account_name ?? r.companyTitle ?? r.company_title ?? '') as string,
        associates:   (r.associates   ?? r.associateName ?? r.associate_name ?? '') as string | string[],
        status:       (r.status       ?? r.statusTitle   ?? r.status_title   ?? '') as string,
        last_updated: (r.last_updated ?? r.lastUpdated   ?? '') as string,
      }))
      setRows(list)
    } catch {
      setFetchError('Unable to reach the server.')
    } finally {
      setLoading(false)
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    await doSearch(filters)
  }

  async function handleExport() {
    setExporting(true)
    setFetchError(null)
    try {
      const statuses: string[] = []
      if (filters.status_active)   statuses.push('active')
      if (filters.status_prospect) statuses.push('prospect')
      if (filters.status_definite) statuses.push('definite')

      const body: Record<string, unknown> = {}
      if (filters.city)                 body.city              = filters.city
      if (filters.state)                body.state             = filters.state
      if (filters.country_id)           body.country_id        = filters.country_id
      if (filters.date_from)            body.date_from         = filters.date_from
      if (filters.date_to)              body.date_to           = filters.date_to
      if (filters.org_type)             body.organization_type = filters.org_type
      if (statuses.length)              body.lead_status       = statuses
      if (filters.associate_ids.length) body.associate_data    = filters.associate_ids

      const res = await fetch(`${API_BASE}/api/lead-report/export-account`, {
        method: 'POST',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })

      const json = await res.json().catch(() => null)

      if (!res.ok) {
        setFetchError(json?.message ?? 'Export failed.')
        return
      }

      const fileUrl: string = json?.url ?? json?.file_url ?? json?.data?.url ?? json?.data ?? json
      if (typeof fileUrl !== 'string' || !fileUrl || !isSafeDownloadUrl(fileUrl)) {
        setFetchError('Export failed: no file URL returned.')
        return
      }

      const a = document.createElement('a')
      a.href = fileUrl
      a.download = 'account-report.xlsx'
      a.click()
    } catch {
      setFetchError('Export failed. Unable to reach the server.')
    } finally {
      setExporting(false)
    }
  }

  // ─── Render ───────────────────────────────────────────────────────────────

  return (
    <div className="p-6 space-y-5">

      {/* Header */}
      <div className="flex items-center gap-3">
        <div className="p-2 rounded-lg bg-violet-50">
          <Users size={18} className="text-violet-600" />
        </div>
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">Account Report</h2>
          <p className="text-[13px] text-slate-500 mt-0.5">Filter accounts by criteria and view results</p>
        </div>
      </div>

      {/* Filter Form */}
      <form onSubmit={handleSubmit} className="bg-white rounded-xl shadow-sm border border-slate-200/60 p-5 space-y-5">
        <p className="text-[12px] font-semibold uppercase tracking-widest text-slate-400">Filter Criteria</p>

        {/* Row 1: City · State · Country · Org Type */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-[12px] font-medium text-slate-600">City</label>
            <input
              type="text"
              maxLength={100}
              placeholder="e.g. New York"
              value={filters.city}
              onChange={e => setFilters(f => ({ ...f, city: e.target.value }))}
              className="h-9 px-3 text-[13px] bg-slate-50 border border-slate-200 rounded-lg placeholder-slate-400
                focus:outline-none focus:ring-2 focus:ring-violet-100 focus:border-violet-300 transition-all"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-[12px] font-medium text-slate-600">State</label>
            <input
              type="text"
              maxLength={100}
              placeholder="e.g. NY"
              value={filters.state}
              onChange={e => setFilters(f => ({ ...f, state: e.target.value }))}
              className="h-9 px-3 text-[13px] bg-slate-50 border border-slate-200 rounded-lg placeholder-slate-400
                focus:outline-none focus:ring-2 focus:ring-violet-100 focus:border-violet-300 transition-all"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-[12px] font-medium text-slate-600">Country</label>
            <select
              value={filters.country_id}
              onChange={e => setFilters(f => ({ ...f, country_id: e.target.value }))}
              disabled={metaLoading}
              className="h-9 px-3 text-[13px] bg-slate-50 border border-slate-200 rounded-lg
                focus:outline-none focus:ring-2 focus:ring-violet-100 focus:border-violet-300 transition-all
                disabled:opacity-60"
            >
              <option value="">All Countries</option>
              {countries.map(c => (
                <option key={c.id} value={c.id}>{c.country_name}</option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-[12px] font-medium text-slate-600">Organization Type</label>
            <select
              value={filters.org_type}
              onChange={e => setFilters(f => ({ ...f, org_type: e.target.value }))}
              disabled={metaLoading}
              className="h-9 px-3 text-[13px] bg-slate-50 border border-slate-200 rounded-lg
                focus:outline-none focus:ring-2 focus:ring-violet-100 focus:border-violet-300 transition-all
                disabled:opacity-60"
            >
              <option value="">All Types</option>
              {orgTypes.map(t => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Row 2: Date From · Date To · Status checkboxes */}
        <div className="flex flex-wrap items-end gap-6">
          <div className="flex flex-col gap-1.5">
            <label className="text-[12px] font-medium text-slate-600">Date From</label>
            <MonthPicker
              mode="start"
              testId="account-report-date_from"
              value={filters.date_from}
              onChange={v => setFilters(f => ({ ...f, date_from: v, date_to: f.date_to && v && f.date_to < v ? '' : f.date_to }))}
              placeholder="Start month"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-[12px] font-medium text-slate-600">Date To</label>
            <MonthPicker
              mode="end"
              testId="account-report-date_to"
              value={filters.date_to}
              onChange={v => setFilters(f => ({ ...f, date_to: v }))}
              placeholder="End month"
              minDate={filters.date_from || undefined}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-[12px] font-medium text-slate-600">Status</label>
            <div className="flex items-center gap-4 h-9">
              {([
                { key: 'status_active',   label: 'Active' },
                { key: 'status_prospect', label: 'Prospect' },
                { key: 'status_definite', label: 'Definite' },
              ] as { key: keyof FilterState; label: string }[]).map(({ key, label }) => (
                <label key={key} className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={filters[key] as boolean}
                    onChange={e => setFilters(f => ({ ...f, [key]: e.target.checked }))}
                    className="w-4 h-4 rounded border-slate-300 accent-violet-600"
                  />
                  <span className="text-[13px] text-slate-700 font-medium">{label}</span>
                </label>
              ))}
            </div>
          </div>
        </div>

        {/* Row 3: Associates list */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <label className="text-[12px] font-medium text-slate-600">Associates</label>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={checkAll}
                disabled={metaLoading || associates.length === 0}
                className="text-[12px] font-medium text-violet-600 hover:text-violet-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                Check All
              </button>
              <span className="text-slate-300 text-[11px]">|</span>
              <button
                type="button"
                onClick={uncheckAll}
                disabled={metaLoading || !someChecked}
                className="text-[12px] font-medium text-slate-500 hover:text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                Uncheck All
              </button>
              {filters.associate_ids.length > 0 && (
                <span className="text-[11px] text-violet-600 font-semibold bg-violet-50 px-2 py-0.5 rounded-full">
                  {filters.associate_ids.length} selected
                </span>
              )}
            </div>
          </div>

          <div className="border border-slate-200 rounded-lg overflow-hidden">
            {/* Search inside the list */}
            <div className="px-3 py-2 border-b border-slate-100 bg-slate-50/60">
              <div className="relative">
                <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <input
                  ref={assocSearchRef}
                  type="text"
                  maxLength={100}
                  placeholder="Search associates…"
                  value={assocSearch}
                  onChange={e => setAssocSearch(e.target.value)}
                  className="w-full pl-7 pr-7 h-7 text-[12px] bg-white border border-slate-200 rounded-md
                    placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-violet-100 focus:border-violet-300 transition-all"
                />
                {assocSearch && (
                  <button
                    type="button"
                    onClick={() => { setAssocSearch(''); assocSearchRef.current?.focus() }}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X size={11} />
                  </button>
                )}
              </div>
            </div>

            {/* Associate checkboxes */}
            <div className="max-h-44 overflow-y-auto divide-y divide-slate-50">
              {metaLoading ? (
                <div className="px-4 py-3 flex items-center gap-2">
                  <span className="w-3.5 h-3.5 border-2 border-slate-200 border-t-violet-500 rounded-full animate-spin" />
                  <span className="text-[12px] text-slate-400">Loading associates…</span>
                </div>
              ) : visibleAssociates.length === 0 ? (
                <p className="px-4 py-3 text-[12px] text-slate-400">
                  {assocSearch ? 'No matches found.' : 'No associates available.'}
                </p>
              ) : (
                visibleAssociates.map(a => (
                  <label
                    key={a.id}
                    className={clsx(
                      'flex items-center gap-3 px-4 py-2.5 cursor-pointer select-none transition-colors',
                      filters.associate_ids.includes(a.id)
                        ? 'bg-violet-50/60'
                        : 'hover:bg-slate-50'
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={filters.associate_ids.includes(a.id)}
                      onChange={() => toggleAssociate(a.id)}
                      className="w-4 h-4 rounded border-slate-300 accent-violet-600 shrink-0"
                    />
                    <span className={clsx(
                      'text-[13px] flex-1',
                      filters.associate_ids.includes(a.id) ? 'text-violet-800 font-medium' : 'text-slate-700'
                    )}>
                      {a.name}
                    </span>
                  </label>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-3 pt-1">
          <button
            type="submit"
            disabled={loading}
            className="flex items-center gap-2 px-5 h-9 bg-violet-600 hover:bg-violet-700 disabled:bg-violet-400 text-white text-[13px] font-semibold rounded-lg transition-colors"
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
            onClick={handleClear}
            className="flex items-center gap-2 px-4 h-9 border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-[13px] font-medium rounded-lg transition-colors"
          >
            <X size={13} />
            Clear
          </button>
          <button
            type="button"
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
          <p className="text-[13px] text-red-700 flex-1">{fetchError}</p>
        </div>
      )}

      {/* Results Table */}
      {submitted && (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200/60 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
            <span className="text-[12px] font-semibold uppercase tracking-widest text-slate-400">Results</span>
            {!loading && (
              <span className="text-[12px] text-slate-400">{rows.length} record{rows.length === 1 ? '' : 's'}</span>
            )}
          </div>

          <div className={REPORT_SCROLL_BOX}>
            <table className="w-full">
              <thead className={REPORT_STICKY_HEAD}>
                <tr>
                  {['ID', 'Account Name', 'Associates', 'Status', 'Last Updated'].map((h, i) => (
                    <th
                      key={i}
                      className="px-5 py-3 text-left text-[11px] font-semibold text-slate-400 uppercase tracking-wider whitespace-nowrap"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <tr key={i} className="border-b border-slate-50">
                      <td className="px-5 py-3"><div className="h-3 w-10 bg-slate-100 rounded animate-pulse" /></td>
                      <td className="px-5 py-3"><div className="h-3 w-40 bg-slate-100 rounded animate-pulse" /></td>
                      <td className="px-5 py-3"><div className="h-3 w-32 bg-slate-100 rounded animate-pulse" /></td>
                      <td className="px-5 py-3"><div className="h-5 w-20 bg-slate-100 rounded-full animate-pulse" /></td>
                      <td className="px-5 py-3"><div className="h-3 w-28 bg-slate-100 rounded animate-pulse" /></td>
                    </tr>
                  ))
                ) : rows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-14 text-center text-[13px] text-slate-400">
                      No accounts match the selected criteria.
                    </td>
                  </tr>
                ) : rows.map(row => (
                  <tr key={row.id} className="border-b border-slate-50 hover:bg-slate-50/60 transition-colors">
                    <td className="px-5 py-3.5">
                      <span className="text-[12px] font-mono text-slate-400">#{row.id}</span>
                    </td>
                    <td className="px-5 py-3.5">
                      <span className="text-[13px] font-medium text-slate-800">{row.account_name || '—'}</span>
                    </td>
                    <td className="px-5 py-3.5">
                      <span className="text-[12px] text-slate-600">
                        {Array.isArray(row.associates)
                          ? row.associates.join(', ') || '—'
                          : row.associates || '—'}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <span className={clsx('text-[11px] font-semibold px-2.5 py-1 rounded-full capitalize', statusStyle(row.status))}>
                        {row.status || '—'}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <span className="text-[12px] text-slate-500 whitespace-nowrap">{fmtDate(row.last_updated)}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
