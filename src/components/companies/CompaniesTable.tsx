'use client'

import { useEffect, useState } from 'react'
import { Search, Plus, MoreHorizontal, Download, ChevronUp, ChevronDown, ArrowUpDown, ChevronLeft, ChevronRight } from 'lucide-react'
import clsx from 'clsx'
import type { ApiCompany } from './CompanyTypes'
import { API_BASE, getToken } from '@/lib/auth'
import type { CompanyFilter, CompanySortDir, CompanySortKey } from '@/app/(admin)/companies/page'

const statusStyle = {
  true: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
  false: 'bg-slate-100 text-slate-500 ring-1 ring-slate-200',
} as const

function fmt(d?: string) {
  if (!d) return '—'
  return new Date(d).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
}

const FILTERS: CompanyFilter[] = ['all', 'active', 'inactive']

interface Props {
  companies: ApiCompany[]
  loading: boolean
  searchInput: string
  onSearchChange: (v: string) => void
  filter: CompanyFilter
  filterCounts: { all: number; active: number; inactive: number }
  onFilterChange: (f: CompanyFilter) => void
  sortKey: CompanySortKey
  sortDir: CompanySortDir
  onSortChange: (key: CompanySortKey, dir: CompanySortDir) => void
  page: number
  total: number
  lastPage: number
  perPage: number
  onPageChange: (page: number) => void
  onAdd?: () => void
  onEdit?: (company: ApiCompany) => void
  onDelete?: (company: ApiCompany) => void
}

function SortIcon({ active, dir }: { active: boolean; dir: CompanySortDir }) {
  if (!active) return <ArrowUpDown size={11} className="opacity-25 shrink-0" />
  return dir === 'asc'
    ? <ChevronUp size={12} className="text-brand-navy shrink-0" />
    : <ChevronDown size={12} className="text-brand-navy shrink-0" />
}

function getPageNumbers(current: number, last: number): (number | '...')[] {
  if (last <= 7) return Array.from({ length: last }, (_, i) => i + 1)
  if (current <= 4) return [1, 2, 3, 4, 5, '...', last]
  if (current >= last - 3) return [1, '...', last - 4, last - 3, last - 2, last - 1, last]
  return [1, '...', current - 1, current, current + 1, '...', last]
}

export default function CompaniesTable({
  companies, loading,
  searchInput, onSearchChange,
  filter, filterCounts, onFilterChange,
  sortKey, sortDir, onSortChange,
  page, total, lastPage, perPage, onPageChange,
  onAdd, onEdit, onDelete,
}: Props) {
  const [menu, setMenu] = useState<{ id: number; x: number; y: number } | null>(null)
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)

  useEffect(() => {
    if (!menu) return
    const close = () => setMenu(null)
    window.addEventListener('scroll', close, true)
    window.addEventListener('resize', close)
    return () => {
      window.removeEventListener('scroll', close, true)
      window.removeEventListener('resize', close)
    }
  }, [menu])

  function handleSortClick(key: CompanySortKey) {
    onSortChange(key, sortKey === key && sortDir === 'asc' ? 'desc' : 'asc')
  }

  async function handleExport() {
    setExporting(true)
    setExportError(null)
    try {
      const token = getToken()
      const params = new URLSearchParams()
      if (searchInput) params.set('search', searchInput)
      params.set('sort_by', sortKey)
      params.set('sort_dir', sortDir)
      const query = params.size ? `?${params.toString()}` : ''
      const res = await fetch(`${API_BASE}/api/companies/export${query}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      const text = await res.text().catch(() => '')
      if (!res.ok) {
        setExportError('Export failed. Please try again.')
        return
      }
      let fileUrl: string
      try {
        fileUrl = JSON.parse(text)
      } catch {
        fileUrl = text
      }
      if (typeof fileUrl !== 'string' || !fileUrl) {
        setExportError('Export failed. Please try again.')
        return
      }
      const filename = fileUrl.split('/').pop() ?? 'export.xlsx'
      const a = document.createElement('a')
      a.href = fileUrl
      a.download = filename
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
    } catch {
      setExportError('Export failed. Please try again.')
    } finally {
      setExporting(false)
    }
  }

  const thBase = 'px-5 py-3 text-left text-[11px] font-semibold text-slate-400 uppercase tracking-wider'

  function SortableTh({ label, sk, className }: { label: string; sk: CompanySortKey; className?: string }) {
    return (
      <th className={clsx(thBase, className)}>
        <button
          data-testid={`companies-sort-${sk}`}
          onClick={() => handleSortClick(sk)}
          className="flex items-center gap-1 hover:text-slate-600 transition-colors"
        >
          {label}
          <SortIcon active={sortKey === sk} dir={sortDir} />
        </button>
      </th>
    )
  }

  const from = total === 0 ? 0 : (page - 1) * perPage + 1
  const to = Math.min(page * perPage, total)
  const pageNumbers = getPageNumbers(page, lastPage)

  return (
    <div
      className="bg-white rounded-xl shadow-sm border border-slate-200/60 overflow-hidden"
      onClick={() => setMenu(null)}
    >
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-3 px-5 py-4 border-b border-slate-100">
        <div className="relative flex-1 min-w-[200px] max-w-xs">
          <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            data-testid="companies-search"
            type="text"
            placeholder="Search companies…"
            maxLength={100}
            value={searchInput}
            onChange={e => onSearchChange(e.target.value)}
            className="w-full pl-8 pr-3 h-8 text-[13px] bg-slate-50 border border-slate-200 rounded-lg
              placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-300 transition-all"
          />
        </div>

        {/* Filter tabs */}
        <div className="flex items-center bg-slate-100 rounded-lg p-0.5 gap-0.5">
          {FILTERS.map(f => (
            <button
              key={f}
              data-testid={`companies-filter-${f}`}
              onClick={() => onFilterChange(f)}
              className={clsx(
                'px-3 h-7 text-[12px] font-medium rounded-md capitalize transition-all',
                filter === f
                  ? 'bg-white text-slate-800 shadow-sm'
                  : 'text-slate-500 hover:text-slate-700'
              )}
            >
              {f}
              {filterCounts[f] > 0 && (
                <span className="ml-0.5 opacity-60">({filterCounts[f]})</span>
              )}
            </button>
          ))}
        </div>

        <div className="ml-auto flex items-center gap-2">
          {exportError && (
            <span data-testid="companies-export-error" className="text-[12px] text-red-600">{exportError}</span>
          )}
          <button
            data-testid="companies-export"
            onClick={handleExport}
            disabled={exporting}
            className="flex items-center gap-1.5 px-3.5 h-8 border border-slate-200 hover:bg-slate-50 text-slate-600 text-[13px] font-medium rounded-lg transition-colors shrink-0 disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {exporting
              ? <span className="w-3.5 h-3.5 border-2 border-slate-300 border-t-slate-600 rounded-full animate-spin" />
              : <Download size={14} />}
            Export
          </button>

          {onAdd && (
            <button
              data-testid="companies-add"
              onClick={onAdd}
              className="flex items-center gap-1.5 px-3.5 h-8 bg-blue-600 hover:bg-blue-700 text-white text-[13px] font-medium rounded-lg transition-colors shrink-0"
            >
              <Plus size={14} />
              Add Company
            </button>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="border-b border-slate-100">
              <SortableTh label="ID" sk="id" className="hidden md:table-cell w-16" />
              <SortableTh label="Title" sk="title" />
              <SortableTh label="Status" sk="status" />
              <SortableTh label="Created" sk="created_at" className="hidden xl:table-cell" />
              <th className={clsx(thBase, 'w-10')} />
            </tr>
          </thead>
          <tbody>
            {loading ? (
              Array.from({ length: perPage }).map((_, i) => (
                <tr key={i} className="border-b border-slate-50">
                  <td className="px-5 py-3.5 hidden md:table-cell">
                    <div className="w-8 h-3 bg-slate-100 rounded animate-pulse" />
                  </td>
                  <td className="px-5 py-3.5">
                    <div className="w-40 h-3 bg-slate-100 rounded animate-pulse" />
                  </td>
                  <td className="px-5 py-3.5">
                    <div className="w-16 h-5 bg-slate-100 rounded-full animate-pulse" />
                  </td>
                  <td className="px-5 py-3.5 hidden xl:table-cell">
                    <div className="w-20 h-3 bg-slate-100 rounded animate-pulse" />
                  </td>
                  <td className="px-3 py-3.5" />
                </tr>
              ))
            ) : companies.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-5 py-14 text-center text-[13px] text-slate-400">
                  {searchInput || filter !== 'all' ? 'No companies match your search.' : 'No companies yet. Add one to get started.'}
                </td>
              </tr>
            ) : companies.map(company => (
              <tr
                key={company.id}
                data-testid={`companies-row-${company.id}`}
                className="border-b border-slate-50 hover:bg-slate-50/60 transition-colors"
                onClick={() => setMenu(null)}
              >
                {/* ID */}
                <td className="px-5 py-3.5 hidden md:table-cell">
                  <span className="text-[12px] font-mono text-slate-400">#{company.id}</span>
                </td>

                {/* Title */}
                <td className="px-5 py-3.5">
                  <p className="text-[13px] font-semibold text-slate-800 leading-tight truncate max-w-xs">
                    {company.title}
                  </p>
                </td>

                {/* Status */}
                <td className="px-5 py-3.5">
                  <span className={clsx('text-[11px] font-semibold px-2.5 py-1 rounded-full', statusStyle[String(company.status) as 'true' | 'false'])}>
                    {company.status ? 'Active' : 'Inactive'}
                  </span>
                </td>

                {/* Created */}
                <td className="px-5 py-3.5 text-[12px] text-slate-400 hidden xl:table-cell">
                  {fmt(company.created_at)}
                </td>

                {/* Actions */}
                <td className="px-3 py-3.5">
                  <div className="relative" onClick={e => e.stopPropagation()}>
                    {(onEdit || onDelete) && (
                      <>
                        <button
                          data-testid={`companies-row-${company.id}-menu`}
                          onClick={e => {
                            if (menu !== null && menu.id === company.id) { setMenu(null); return }
                            const r = e.currentTarget.getBoundingClientRect()
                            setMenu({ id: company.id, x: r.right, y: r.bottom })
                          }}
                          className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition-colors"
                        >
                          <MoreHorizontal size={15} />
                        </button>
                        {menu !== null && menu.id === company.id && (
                          <div
                            style={{ position: 'fixed', top: menu.y + 4, left: menu.x - 144 }}
                            className="w-36 bg-white rounded-xl border border-slate-200 shadow-xl z-50 py-1 overflow-hidden"
                          >
                            {onEdit && (
                              <button
                                data-testid={`companies-row-${company.id}-edit`}
                                onClick={() => { setMenu(null); onEdit(company) }}
                                className="w-full text-left px-4 py-2 text-[13px] text-slate-700 hover:bg-slate-50 transition-colors"
                              >
                                Edit details
                              </button>
                            )}
                            {onDelete && (
                              <button
                                data-testid={`companies-row-${company.id}-delete`}
                                onClick={() => { setMenu(null); onDelete(company) }}
                                className="w-full text-left px-4 py-2 text-[13px] text-red-600 hover:bg-red-50 transition-colors"
                              >
                                Remove
                              </button>
                            )}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Footer — pagination */}
      {!loading && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-t border-slate-100">
          <p className="text-[12px] text-slate-400 shrink-0">
            {total === 0 ? '0 companies' : `Showing ${from}–${to} of ${total} companies`}
          </p>

          {lastPage > 1 && (
            <div className="flex items-center gap-1">
              <button
                data-testid="companies-prev-page"
                onClick={() => onPageChange(page - 1)}
                disabled={page === 1}
                className="w-7 h-7 flex items-center justify-center rounded-lg border border-slate-200 text-slate-500
                  hover:bg-slate-50 hover:text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
              >
                <ChevronLeft size={13} />
              </button>

              {pageNumbers.map((n, i) =>
                n === '...'
                  ? (
                    <span key={`e${i}`} className="w-7 h-7 flex items-center justify-center text-[12px] text-slate-400">
                      …
                    </span>
                  ) : (
                    <button
                      key={n}
                      data-testid={`companies-page-${n}`}
                      onClick={() => onPageChange(n as number)}
                      className={clsx(
                        'w-7 h-7 flex items-center justify-center rounded-lg text-[12px] font-medium transition-all',
                        page === n
                          ? 'bg-brand-navy text-white shadow-sm'
                          : 'border border-slate-200 text-slate-600 hover:bg-slate-50'
                      )}
                    >
                      {n}
                    </button>
                  )
              )}

              <button
                data-testid="companies-next-page"
                onClick={() => onPageChange(page + 1)}
                disabled={page === lastPage}
                className="w-7 h-7 flex items-center justify-center rounded-lg border border-slate-200 text-slate-500
                  hover:bg-slate-50 hover:text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
              >
                <ChevronRight size={13} />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
