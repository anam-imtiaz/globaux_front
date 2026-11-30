'use client'

import { useState, useEffect, useCallback } from 'react'
import { Search, X, Clock, Download } from 'lucide-react'
import AgingReportTable, { type AgingReportGroup } from '@/components/reports/AgingReportTable'
import { API_BASE, getToken } from '@/lib/auth'
import { isSafeDownloadUrl } from '@/lib/url'

interface FilterState {
  aging_from: string
  aging_to: string
}

const EMPTY_FILTERS: FilterState = {
  aging_from: '30',
  aging_to: '90',
}

export default function AgingReportPage() {
  const [filters, setFilters] = useState<FilterState>(EMPTY_FILTERS)
  const [submitted, setSubmitted] = useState(false)
  const [loading, setLoading] = useState(false)
  const [groups, setGroups] = useState<AgingReportGroup[]>([])
  const [fetchError, setFetchError] = useState<string | null>(null)
  const [exporting, setExporting] = useState(false)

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
      if (f.aging_from) params.set('start', f.aging_from)
      if (f.aging_to) params.set('end', f.aging_to)

      const res = await fetch(`${API_BASE}/api/aging-report?${params.toString()}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      const data = await res.json()
      if (!res.ok) {
        setFetchError(data?.message ?? 'Failed to load report.')
        return
      }

      const agingData = data?.data?.aging_data
      setGroups(Array.isArray(agingData) ? agingData : [])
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
    try {
      const token = getToken()
      const params = new URLSearchParams()
      if (filters.aging_from) params.set('start', filters.aging_from)
      if (filters.aging_to) params.set('end', filters.aging_to)

      const res = await fetch(`${API_BASE}/api/aging-report/download?${params.toString()}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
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
      a.download = `aging-report-${filters.aging_from}-${filters.aging_to}.xlsx`
      a.click()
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
        <div className="p-2 rounded-lg bg-violet-50">
          <Clock size={18} className="text-violet-600" />
        </div>
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">Aging Report</h2>
          <p className="text-[13px] text-slate-500 mt-0.5">View outstanding placement fees by aging period</p>
        </div>
      </div>

      {/* Filter Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-xl shadow-sm border border-slate-200/60 p-5 space-y-5"
      >
        <p className="text-[12px] font-semibold uppercase tracking-widest text-slate-400">Filter Criteria</p>

        <div className="flex flex-wrap items-end gap-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-[12px] font-medium text-slate-600">Aging Of</label>
            <input
              type="number"
              min={0}
              data-testid="aging-report-aging_from"
              placeholder="e.g. 30"
              value={filters.aging_from}
              onChange={e => setFilters(f => ({ ...f, aging_from: e.target.value }))}
              className="h-9 w-32 px-3 text-[13px] bg-slate-50 border border-slate-200 rounded-lg placeholder-slate-400
                focus:outline-none focus:ring-2 focus:ring-violet-100 focus:border-violet-300 transition-all"
            />
          </div>

          <span className="text-[13px] font-medium text-slate-500 pb-1.5">to</span>

          <div className="flex flex-col gap-1.5">
            <label className="text-[12px] font-medium text-slate-600">Days</label>
            <input
              type="number"
              min={0}
              data-testid="aging-report-aging_to"
              placeholder="e.g. 60"
              value={filters.aging_to}
              onChange={e => setFilters(f => ({ ...f, aging_to: e.target.value }))}
              className="h-9 w-32 px-3 text-[13px] bg-slate-50 border border-slate-200 rounded-lg placeholder-slate-400
                focus:outline-none focus:ring-2 focus:ring-violet-100 focus:border-violet-300 transition-all"
            />
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-3 pt-1">
          <button
            type="submit"
            data-testid="aging-report-submit"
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
            data-testid="aging-report-clear"
            onClick={handleClear}
            className="flex items-center gap-2 px-4 h-9 border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-[13px] font-medium rounded-lg transition-colors"
          >
            <X size={13} />
            Clear
          </button>
          <button
            type="button"
            data-testid="aging-report-export"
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
          <p data-testid="aging-report-error" className="text-[13px] text-red-700 flex-1">{fetchError}</p>
        </div>
      )}

      {/* Results */}
      {submitted && (
        <AgingReportTable groups={groups} loading={loading} />
      )}
    </div>
  )
}
