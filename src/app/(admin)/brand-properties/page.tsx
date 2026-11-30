'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Hotel, CheckCircle2, XCircle, Trash2, AlertCircle } from 'lucide-react'
import BrandPropertiesTable, { PER_PAGE } from '@/components/brand-properties/BrandPropertiesTable'
import type {
  ApiBrandProperty, BrandPropertyFilter, BrandPropertySortDir, BrandPropertySortKey,
} from '@/components/brand-properties/BrandPropertyTypes'
import { API_BASE, getToken } from '@/lib/auth'
import { usePermission } from '@/hooks/usePermission'

const SEARCH_DEBOUNCE_MS = 400

function toCount(v: unknown): number | null {
  const n = Number(v)
  return v === undefined || v === null || Number.isNaN(n) ? null : n
}

export default function BrandPropertiesPage() {
  const router = useRouter()
  const canCreate = usePermission('brand-properties.create')
  const canEdit = usePermission('brand-properties.edit')
  const canDelete = usePermission('brand-properties.delete')

  const [properties, setProperties] = useState<ApiBrandProperty[]>([])
  const [loadingProperties, setLoadingProperties] = useState(true)
  const [fetchError, setFetchError] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<ApiBrandProperty | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const [total, setTotal] = useState(0)
  const [totalActive, setTotalActive] = useState<number | null>(null)
  const [totalInactive, setTotalInactive] = useState<number | null>(null)
  const [page, setPage] = useState(1)
  const [lastPage, setLastPage] = useState(1)

  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [filter, setFilter] = useState<BrandPropertyFilter>('all')
  const [sortBy, setSortBy] = useState<BrandPropertySortKey>('title')
  const [sortDir, setSortDir] = useState<BrandPropertySortDir>('asc')

  // Debounce the search box before it hits the API. Changing the search, filter or
  // sort resets to page 1 in the same update, so only one request goes out.
  useEffect(() => {
    if (search === debouncedSearch) return
    const t = setTimeout(() => {
      setDebouncedSearch(search)
      setPage(1)
    }, SEARCH_DEBOUNCE_MS)
    return () => clearTimeout(t)
  }, [search, debouncedSearch])

  // Search, status filter, sort and pagination all go to the API — the table only
  // renders the page it is handed.
  const fetchProperties = useCallback(async () => {
    setLoadingProperties(true)
    setFetchError(null)
    try {
      const token = getToken()
      const params = new URLSearchParams()
      params.set('page', String(page))
      params.set('per_page', String(PER_PAGE))
      params.set('sort_by', sortBy)
      params.set('sort_dir', sortDir)
      if (debouncedSearch) params.set('search', debouncedSearch)
      if (filter === 'active') params.set('status', '1')
      if (filter === 'inactive') params.set('status', '0')

      const res = await fetch(`${API_BASE}/api/brand-properties?${params}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      const data = await res.json()
      if (!res.ok) {
        setFetchError(data?.message ?? 'Failed to load brand properties.')
        return
      }
      const list: ApiBrandProperty[] = Array.isArray(data)
        ? data
        : (data.data ?? data.brand_properties ?? data.brandProperties ?? [])
      const rows = Array.isArray(list) ? list : []
      setProperties(rows)
      setTotal(toCount(data?.meta?.total ?? data?.total) ?? rows.length)
      setLastPage(toCount(data?.meta?.last_page ?? data?.last_page) ?? 1)
      setTotalActive(toCount(data?.total_active ?? data?.meta?.total_active))
      setTotalInactive(toCount(data?.total_inactive ?? data?.meta?.total_inactive))
    } catch {
      setFetchError('Unable to reach the server.')
    } finally {
      setLoadingProperties(false)
    }
  }, [page, sortBy, sortDir, debouncedSearch, filter])

  useEffect(() => { fetchProperties() }, [fetchProperties])

  function handleSort(key: BrandPropertySortKey) {
    if (sortBy === key) {
      setSortDir(d => (d === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortBy(key)
      setSortDir('asc')
    }
    setPage(1)
  }

  function handleFilterChange(next: BrandPropertyFilter) {
    setFilter(next)
    setPage(1)
  }

  async function handleDelete() {
    if (!deleteTarget) return
    setDeleting(true)
    setDeleteError(null)
    try {
      const token = getToken()
      const res = await fetch(`${API_BASE}/api/brand-properties/${deleteTarget.id}`, {
        method: 'DELETE',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        setDeleteError(data?.message ?? 'Failed to remove brand property.')
        return
      }
      setDeleteTarget(null)
      // Refetch so the page backfills from the server; step back a page if this
      // was the last row on it.
      if (properties.length === 1 && page > 1) setPage(p => p - 1)
      else fetchProperties()
    } catch {
      setDeleteError('Unable to reach the server.')
    } finally {
      setDeleting(false)
    }
  }

  // Active/Inactive come from the API's total_active/total_inactive; "—" if it
  // doesn't send them (a single page can't tell us the overall split).
  const stats = [
    { label: 'Total', value: total, icon: Hotel, bg: 'bg-blue-50', color: 'text-blue-600' },
    { label: 'Active', value: totalActive ?? '—', icon: CheckCircle2, bg: 'bg-emerald-50', color: 'text-emerald-600' },
    { label: 'Inactive', value: totalInactive ?? '—', icon: XCircle, bg: 'bg-slate-100', color: 'text-slate-500' },
  ]
  const filterCounts = totalActive !== null && totalInactive !== null
    ? { all: totalActive + totalInactive, active: totalActive, inactive: totalInactive }
    : null

  return (
    <div className="p-6 space-y-5">
      <div>
        <h2 className="text-xl font-bold text-slate-900 tracking-tight">Brand Properties</h2>
        <p className="text-[13px] text-slate-500 mt-0.5">Manage brand property records</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
        {stats.map(({ label, value, icon: Icon, bg, color }) => (
          <div key={label} className="bg-white rounded-xl border border-slate-200/60 shadow-sm px-5 py-4 flex items-center gap-4">
            <div className={`p-2 rounded-lg ${bg} shrink-0`}>
              <Icon size={16} className={color} />
            </div>
            <div>
              <p className="text-2xl font-bold text-slate-900 leading-none">
                {loadingProperties ? (
                  <span className="inline-block w-6 h-5 bg-slate-100 rounded animate-pulse" />
                ) : value}
              </p>
              <p className="text-[12px] text-slate-500 mt-1">{label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Fetch error */}
      {fetchError && (
        <div className="flex items-center gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3">
          <AlertCircle size={15} className="text-red-500 shrink-0" />
          <p data-testid="brand-properties-fetch-error" className="text-[13px] text-red-700 flex-1">{fetchError}</p>
          <button
            data-testid="brand-properties-fetch-retry"
            onClick={fetchProperties}
            className="text-[12px] font-semibold text-red-700 underline underline-offset-2 hover:text-red-800"
          >
            Retry
          </button>
        </div>
      )}

      <BrandPropertiesTable
        properties={properties}
        loading={loadingProperties}
        total={total}
        counts={filterCounts}
        search={search}
        onSearchChange={setSearch}
        filter={filter}
        onFilterChange={handleFilterChange}
        sortBy={sortBy}
        sortDir={sortDir}
        onSort={handleSort}
        page={page}
        lastPage={lastPage}
        onPageChange={setPage}
        canExport={canEdit}
        onAdd={canCreate ? () => router.push('/brand-properties/add') : undefined}
        onEdit={canEdit ? property => router.push(`/brand-properties/edit?id=${property.id}`) : undefined}
        onDelete={canDelete ? property => { setDeleteError(null); setDeleteTarget(property) } : undefined}
      />

      {/* Delete confirm dialog */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm"
          onClick={() => !deleting && setDeleteTarget(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-center w-11 h-11 rounded-xl bg-red-50 mb-4">
              <Trash2 size={18} className="text-red-500" />
            </div>
            <h3 className="text-[15px] font-semibold text-slate-800">Remove Property</h3>
            <p className="text-[13px] text-slate-500 mt-1.5 leading-snug">
              Are you sure you want to remove{' '}
              <span className="font-semibold text-slate-700">{deleteTarget.title}</span>?
              This action cannot be undone.
            </p>

            {deleteError && (
              <div data-testid="brand-properties-delete-error" className="mt-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5">
                <AlertCircle size={13} className="text-red-500 mt-0.5 shrink-0" />
                <p className="text-[12px] text-red-700">{deleteError}</p>
              </div>
            )}

            <div className="flex gap-2 mt-5">
              <button
                data-testid="brand-properties-delete-cancel"
                onClick={() => { setDeleteTarget(null); setDeleteError(null) }}
                disabled={deleting}
                className="flex-1 h-9 text-[13px] font-medium text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50 transition-all disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                data-testid="brand-properties-delete-confirm"
                onClick={handleDelete}
                disabled={deleting}
                className="flex-1 h-9 flex items-center justify-center gap-1.5 text-[13px] font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-all disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {deleting && (
                  <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                )}
                Remove
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
