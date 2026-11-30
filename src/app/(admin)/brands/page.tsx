'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Tag, CheckCircle2, XCircle, Trash2, AlertCircle } from 'lucide-react'
import BrandsTable, { type BrandFilter, type BrandSortBy, type SortDir } from '@/components/brands/BrandsTable'
import type { ApiBrand } from '@/components/brands/BrandTypes'
import { API_BASE, getToken } from '@/lib/auth'
import { isSafeDownloadUrl } from '@/lib/url'
import { useModulePermissions } from '@/hooks/usePermission'

const PER_PAGE = 10
const SEARCH_DEBOUNCE_MS = 400

export default function BrandsPage() {
  const router = useRouter()
  const { canAdd, canEdit, canDelete } = useModulePermissions('brand')

  const [brands, setBrands] = useState<ApiBrand[]>([])
  const [loadingBrands, setLoadingBrands] = useState(true)
  const [fetchError, setFetchError] = useState<string | null>(null)

  const [total, setTotal] = useState(0)
  const [totalActive, setTotalActive] = useState(0)
  const [totalInactive, setTotalInactive] = useState(0)
  const [page, setPage] = useState(1)
  const [lastPage, setLastPage] = useState(1)

  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [filter, setFilter] = useState<BrandFilter>('all')
  const [sortBy, setSortBy] = useState<BrandSortBy>('title')
  const [sortDir, setSortDir] = useState<SortDir>('asc')

  const [deleteTarget, setDeleteTarget] = useState<ApiBrand | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)

  // Debounce the search box before it hits the API.
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), SEARCH_DEBOUNCE_MS)
    return () => clearTimeout(t)
  }, [search])

  // Reset to page 1 whenever the search term or status filter changes.
  useEffect(() => { setPage(1) }, [debouncedSearch, filter])

  function buildParams() {
    const params = new URLSearchParams()
    params.set('page', String(page))
    params.set('per_page', String(PER_PAGE))
    params.set('sort_by', sortBy)
    params.set('sort_dir', sortDir)
    if (debouncedSearch) params.set('search', debouncedSearch)
    if (filter === 'active') params.set('status', '1')
    if (filter === 'inactive') params.set('status', '0')
    return params
  }

  const fetchBrands = useCallback(async () => {
    setLoadingBrands(true)
    setFetchError(null)
    try {
      const token = getToken()
      const params = buildParams()
      const res = await fetch(`${API_BASE}/api/brands?${params}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      const data = await res.json()
      if (!res.ok) {
        setFetchError(data?.message ?? 'Failed to load brands.')
        return
      }
      const list: ApiBrand[] = Array.isArray(data) ? data : (data.data ?? [])
      setBrands(Array.isArray(list) ? list : [])
      setTotal(data.meta?.total ?? data.total ?? (Array.isArray(data) ? data.length : 0))
      setLastPage(data.meta?.last_page ?? data.last_page ?? 1)
      setTotalActive(data.total_active ?? 0)
      setTotalInactive(data.total_inactive ?? 0)
    } catch {
      setFetchError('Unable to reach the server.')
    } finally {
      setLoadingBrands(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, sortBy, sortDir, debouncedSearch, filter])

  useEffect(() => { fetchBrands() }, [fetchBrands])

  function handleSort(column: BrandSortBy) {
    if (sortBy === column) {
      setSortDir(d => (d === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortBy(column)
      setSortDir('asc')
    }
  }

  function handleFilterChange(next: BrandFilter) {
    setFilter(next)
  }

  async function handleDelete() {
    if (!deleteTarget) return
    setDeleting(true)
    setDeleteError(null)
    try {
      const token = getToken()
      const res = await fetch(`${API_BASE}/api/brands/${deleteTarget.id}`, {
        method: 'DELETE',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        setDeleteError(data?.message ?? 'Failed to remove brand.')
        return
      }
      setDeleteTarget(null)
      if (brands.length === 1 && page > 1) {
        setPage(p => p - 1)
      } else {
        fetchBrands()
      }
    } catch {
      setDeleteError('Unable to reach the server.')
    } finally {
      setDeleting(false)
    }
  }

  const exportAnchorRef = useRef<HTMLAnchorElement | null>(null)

  async function handleExport() {
    setExporting(true)
    setExportError(null)
    try {
      const token = getToken()
      const params = buildParams()
      params.delete('page')
      params.delete('per_page')
      const res = await fetch(`${API_BASE}/api/brands/export?${params}`, {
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
      setExportError('Export failed. Unable to reach the server.')
    } finally {
      setExporting(false)
    }
  }

  const stats = [
    { label: 'Total', value: total, icon: Tag, bg: 'bg-blue-50', color: 'text-blue-600' },
    { label: 'Active', value: totalActive, icon: CheckCircle2, bg: 'bg-emerald-50', color: 'text-emerald-600' },
    { label: 'Inactive', value: totalInactive, icon: XCircle, bg: 'bg-slate-100', color: 'text-slate-500' },
  ]

  return (
    <div className="p-6 space-y-5">
      <div>
        <h2 className="text-xl font-bold text-slate-900 tracking-tight">Brands</h2>
        <p className="text-[13px] text-slate-500 mt-0.5">Manage brand records</p>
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
                {loadingBrands ? (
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
        <div data-testid="brands-fetch-error" className="flex items-center gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3">
          <AlertCircle size={15} className="text-red-500 shrink-0" />
          <p className="text-[13px] text-red-700 flex-1">{fetchError}</p>
          <button
            data-testid="brands-fetch-retry"
            onClick={fetchBrands}
            className="text-[12px] font-semibold text-red-700 underline underline-offset-2 hover:text-red-800"
          >
            Retry
          </button>
        </div>
      )}

      {/* Export error */}
      {exportError && (
        <div data-testid="brands-export-error" className="flex items-center gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3">
          <AlertCircle size={15} className="text-red-500 shrink-0" />
          <p className="text-[13px] text-red-700 flex-1">{exportError}</p>
        </div>
      )}

      <BrandsTable
        brands={brands}
        loading={loadingBrands}
        canAdd={canAdd}
        canEdit={canEdit}
        canDelete={canDelete}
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
        onAdd={() => router.push('/brands/add')}
        onEdit={brand => router.push(`/brands/edit?id=${brand.id}`)}
        onDelete={brand => { setDeleteError(null); setDeleteTarget(brand) }}
        onExport={handleExport}
        exporting={exporting}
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
            <h3 className="text-[15px] font-semibold text-slate-800">Remove Brand</h3>
            <p className="text-[13px] text-slate-500 mt-1.5 leading-snug">
              Are you sure you want to remove{' '}
              <span className="font-semibold text-slate-700">{deleteTarget.title}</span>?
              This action cannot be undone.
            </p>

            {deleteError && (
              <div className="mt-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5">
                <AlertCircle size={13} className="text-red-500 mt-0.5 shrink-0" />
                <p data-testid="brands-delete-error" className="text-[12px] text-red-700">{deleteError}</p>
              </div>
            )}

            <div className="flex gap-2 mt-5">
              <button
                data-testid="brands-delete-cancel"
                onClick={() => { setDeleteTarget(null); setDeleteError(null) }}
                disabled={deleting}
                className="flex-1 h-9 text-[13px] font-medium text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50 transition-all disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                data-testid="brands-delete-confirm"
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
