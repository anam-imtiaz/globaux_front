'use client'

import { useEffect, useState } from 'react'
import { Search, Plus, MoreHorizontal, ChevronUp, ChevronDown, Download, ChevronLeft, ChevronRight } from 'lucide-react'
import clsx from 'clsx'
import type { ApiBrand } from './BrandTypes'

function statusBadge(status: ApiBrand['status']) {
  if (status === true) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
        Active
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-500 border border-slate-200">
      <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
      Inactive
    </span>
  )
}

export type BrandFilter = 'all' | 'active' | 'inactive'
export type BrandSortBy = 'id' | 'title'
export type SortDir = 'asc' | 'desc'

interface Props {
  brands: ApiBrand[]
  loading: boolean
  canAdd: boolean
  canEdit: boolean
  canDelete: boolean
  search: string
  onSearchChange: (value: string) => void
  filter: BrandFilter
  onFilterChange: (filter: BrandFilter) => void
  sortBy: BrandSortBy
  sortDir: SortDir
  onSort: (column: BrandSortBy) => void
  page: number
  lastPage: number
  onPageChange: (page: number) => void
  onAdd: () => void
  onEdit: (brand: ApiBrand) => void
  onDelete: (brand: ApiBrand) => void
  onExport: () => void
  exporting: boolean
}

const FILTERS: BrandFilter[] = ['all', 'active', 'inactive']

function getPageNumbers(current: number, last: number): (number | '...')[] {
  if (last <= 7) return Array.from({ length: last }, (_, i) => i + 1)
  if (current <= 4) return [1, 2, 3, 4, 5, '...', last]
  if (current >= last - 3) return [1, '...', last - 4, last - 3, last - 2, last - 1, last]
  return [1, '...', current - 1, current, current + 1, '...', last]
}

export default function BrandsTable({
  brands, loading, canAdd, canEdit, canDelete,
  search, onSearchChange, filter, onFilterChange,
  sortBy, sortDir, onSort,
  page, lastPage, onPageChange,
  onAdd, onEdit, onDelete, onExport, exporting,
}: Props) {
  const [menu, setMenu] = useState<{ id: number; x: number; y: number } | null>(null)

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

  const canOpenMenu = canEdit || canDelete

  function SortHeader({ column, label }: { column: BrandSortBy; label: string }) {
    const active = sortBy === column
    return (
      <button
        type="button"
        data-testid={`brands-sort-${column}`}
        onClick={() => onSort(column)}
        className={clsx(
          'flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider transition-colors',
          active ? 'text-slate-700' : 'text-slate-400 hover:text-slate-600',
        )}
      >
        {label}
        {active && (sortDir === 'asc' ? <ChevronUp size={12} /> : <ChevronDown size={12} />)}
      </button>
    )
  }

  const pageNumbers = getPageNumbers(page, Math.max(lastPage, 1))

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
            data-testid="brands-search"
            type="text"
            placeholder="Search brands…"
            value={search}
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
              data-testid={`brands-filter-${f}`}
              onClick={() => onFilterChange(f)}
              className={clsx(
                'px-3 h-7 text-[12px] font-medium rounded-md capitalize transition-all',
                filter === f
                  ? 'bg-white text-slate-800 shadow-sm'
                  : 'text-slate-500 hover:text-slate-700'
              )}
            >
              {f}
            </button>
          ))}
        </div>

        <div className="ml-auto flex items-center gap-2">
          {canEdit && (
            <button
              data-testid="brands-export"
              onClick={onExport}
              disabled={exporting}
              className="flex items-center gap-1.5 px-3.5 h-8 bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 text-[13px] font-medium rounded-lg transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {exporting ? (
                <span className="w-3.5 h-3.5 border-2 border-slate-300 border-t-slate-600 rounded-full animate-spin" />
              ) : (
                <Download size={14} />
              )}
              {exporting ? 'Exporting…' : 'Export'}
            </button>
          )}

          {canAdd && (
            <button
              data-testid="brands-add"
              onClick={onAdd}
              className="flex items-center gap-1.5 px-3.5 h-8 bg-blue-600 hover:bg-blue-700 text-white text-[13px] font-medium rounded-lg transition-colors shrink-0"
            >
              <Plus size={14} />
              Add Brand
            </button>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="border-b border-slate-100">
              <th className="px-5 py-3 text-left hidden md:table-cell w-16">
                <SortHeader column="id" label="ID" />
              </th>
              <th className="px-5 py-3 text-left">
                <SortHeader column="title" label="Title" />
              </th>
              <th className="px-5 py-3 text-left text-[11px] font-semibold text-slate-400 uppercase tracking-wider hidden lg:table-cell">
                Parent
              </th>
              <th className="px-5 py-3 text-left text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                Status
              </th>
              <th className="px-5 py-3 text-left text-[11px] font-semibold text-slate-400 uppercase tracking-wider w-10" />
            </tr>
          </thead>
          <tbody>
            {loading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <tr key={i} className="border-b border-slate-50">
                  <td className="px-5 py-3.5 hidden md:table-cell">
                    <div className="w-8 h-3 bg-slate-100 rounded animate-pulse" />
                  </td>
                  <td className="px-5 py-3.5">
                    <div className="w-40 h-3 bg-slate-100 rounded animate-pulse" />
                  </td>
                  <td className="px-5 py-3.5 hidden lg:table-cell">
                    <div className="w-24 h-3 bg-slate-100 rounded animate-pulse" />
                  </td>
                  <td className="px-5 py-3.5">
                    <div className="w-16 h-5 bg-slate-100 rounded-full animate-pulse" />
                  </td>
                  <td className="px-3 py-3.5" />
                </tr>
              ))
            ) : brands.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-5 py-14 text-center text-[13px] text-slate-400">
                  {search || filter !== 'all' ? 'No brands match your search.' : 'No brands yet. Add one to get started.'}
                </td>
              </tr>
            ) : brands.map(brand => (
              <tr
                key={brand.id}
                data-testid={`brands-row-${brand.id}`}
                className="border-b border-slate-50 hover:bg-slate-50/60 transition-colors"
                onClick={() => setMenu(null)}
              >
                {/* ID */}
                <td className="px-5 py-3.5 hidden md:table-cell">
                  <span className="text-[12px] font-mono text-slate-400">#{brand.id}</span>
                </td>

                {/* Title */}
                <td className="px-5 py-3.5">
                  <p className="text-[13px] text-slate-600 truncate max-w-[180px]">
                    {brand.title}
                  </p>
                </td>

                {/* Parent */}
                <td className="px-5 py-3.5 hidden lg:table-cell">
                  {brand.parent ? (
                    <span className="text-[12px] text-slate-500 bg-slate-100 px-2 py-0.5 rounded font-medium">
                      {brand.parent.title}
                    </span>
                  ) : (
                    <span className="text-[12px] text-slate-300">—</span>
                  )}
                </td>

                {/* Status */}
                <td className="px-5 py-3.5">
                  {statusBadge(brand.status)}
                </td>

                {/* Actions */}
                <td className="px-3 py-3.5">
                  {canOpenMenu && (
                    <div className="relative" onClick={e => e.stopPropagation()}>
                      <button
                        data-testid={`brands-row-${brand.id}-menu`}
                        onClick={e => {
                          if (menu !== null && menu.id === brand.id) { setMenu(null); return }
                          const r = e.currentTarget.getBoundingClientRect()
                          setMenu({ id: brand.id, x: r.right, y: r.bottom })
                        }}
                        className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition-colors"
                      >
                        <MoreHorizontal size={15} />
                      </button>
                      {menu !== null && menu.id === brand.id && (
                        <div
                          style={{ position: 'fixed', top: menu.y + 4, left: menu.x - 144 }}
                          className="w-36 bg-white rounded-xl border border-slate-200 shadow-xl z-50 py-1 overflow-hidden"
                        >
                          {canEdit && (
                            <button
                              data-testid={`brands-row-${brand.id}-edit`}
                              onClick={() => { setMenu(null); onEdit(brand) }}
                              className="w-full text-left px-4 py-2 text-[13px] text-slate-700 hover:bg-slate-50 transition-colors"
                            >
                              Edit details
                            </button>
                          )}
                          {canDelete && (
                            <button
                              data-testid={`brands-row-${brand.id}-delete`}
                              onClick={() => { setMenu(null); onDelete(brand) }}
                              className="w-full text-left px-4 py-2 text-[13px] text-red-600 hover:bg-red-50 transition-colors"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Footer / Pagination */}
      {!loading && (
        <div className="flex items-center justify-between px-5 py-3 border-t border-slate-100">
          <p className="text-[12px] text-slate-400">
            Page {page} of {Math.max(lastPage, 1)}
          </p>
          <div className="flex items-center gap-1">
            <button
              data-testid="brands-page-prev"
              onClick={() => onPageChange(Math.max(1, page - 1))}
              disabled={page <= 1}
              className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronLeft size={14} />
            </button>
            {pageNumbers.map((p, i) =>
              p === '...'
                ? (
                  <span key={`e${i}`} className="w-7 h-7 flex items-center justify-center text-[12px] text-slate-400">
                    …
                  </span>
                ) : (
                  <button
                    key={p}
                    data-testid={`brands-page-${p}`}
                    onClick={() => onPageChange(p)}
                    className={clsx(
                      'min-w-[28px] h-7 px-1.5 text-[12px] font-medium rounded-lg transition-colors',
                      p === page ? 'bg-blue-600 text-white' : 'text-slate-500 hover:bg-slate-100',
                    )}
                  >
                    {p}
                  </button>
                )
            )}
            <button
              data-testid="brands-page-next"
              onClick={() => onPageChange(Math.min(lastPage, page + 1))}
              disabled={page >= lastPage}
              className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
