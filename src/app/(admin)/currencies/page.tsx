'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Trash2, AlertCircle } from 'lucide-react'
import CurrenciesTable from '@/components/currencies/CurrenciesTable'
import type { ApiCurrency, CurrencySortDir, CurrencySortKey } from '@/components/currencies/CurrencyTypes'
import { API_BASE, getToken } from '@/lib/auth'
import { usePermission } from '@/hooks/usePermission'

const PER_PAGE = 10

function normalizeCurrency(raw: Record<string, unknown>): ApiCurrency {
  return {
    id: raw.id as number,
    name: (raw.name as string) ?? (raw.currency_name as string) ?? '',
    currency_code: raw.currency_code as string,
    rate: raw.rate as number,
    sign: raw.sign as string | undefined,
    status: raw.status as boolean | undefined,
    created_at: raw.created_at as string | undefined,
  }
}

export default function CurrenciesPage() {
  const router = useRouter()
  const canCreate = usePermission('currency.create')
  const canEdit   = usePermission('currency.edit')
  const canDelete = usePermission('currency.delete')

  const [currencies, setCurrencies] = useState<ApiCurrency[]>([])
  const [loadingCurrencies, setLoadingCurrencies] = useState(true)
  const [fetchError, setFetchError] = useState<string | null>(null)

  // Pagination meta from server
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [lastPage, setLastPage] = useState(1)

  // Server-side sort / search
  const [searchInput, setSearchInput] = useState('')   // raw input value (immediate)
  const [search, setSearch] = useState('')             // debounced — triggers fetch
  const [sortKey, setSortKey] = useState<CurrencySortKey>('name')
  const [sortDir, setSortDir] = useState<CurrencySortDir>('asc')

  // Delete
  const [deleteTarget, setDeleteTarget] = useState<ApiCurrency | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const fetchCurrencies = useCallback(async (
    p: number, s: string, sk: CurrencySortKey, sd: CurrencySortDir
  ) => {
    setLoadingCurrencies(true)
    setFetchError(null)
    try {
      const token = getToken()
      const params = new URLSearchParams({
        page: String(p),
        per_page: String(PER_PAGE),
        sort_by: sk,
        sort_dir: sd,
      })
      if (s) params.set('search', s)

      const res = await fetch(`${API_BASE}/api/currencies?${params}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      const data = await res.json()
      if (!res.ok) {
        setFetchError(data?.message ?? 'Failed to load currencies.')
        return
      }

      const rawList: Record<string, unknown>[] = Array.isArray(data) ? data : (data.currencies ?? data.data ?? [])
      const list = rawList.map(normalizeCurrency)
      // Laravel's paginated resource response nests these under `meta`;
      // fall back to a flat shape for any endpoint/mocks that don't wrap it.
      const serverTotal = data.meta?.total ?? data.total ?? list.length
      const serverLastPage = data.meta?.last_page ?? data.last_page ?? 1

      setCurrencies(list)
      setTotal(serverTotal)
      setLastPage(serverLastPage)
    } catch {
      setFetchError('Unable to reach the server.')
    } finally {
      setLoadingCurrencies(false)
    }
  }, [])

  // Debounce search input — reset to page 1 when search settles
  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1)
      setSearch(searchInput)
    }, 350)
    return () => clearTimeout(timer)
  }, [searchInput])

  // Fetch whenever page or any server param changes
  const didMount = useRef(false)
  useEffect(() => {
    // Skip the initial render — the search debounce effect fires on mount too
    if (!didMount.current) { didMount.current = true }
    fetchCurrencies(page, search, sortKey, sortDir)
  }, [page, search, sortKey, sortDir, fetchCurrencies])

  function handleSortChange(sk: CurrencySortKey, sd: CurrencySortDir) {
    setSortKey(sk)
    setSortDir(sd)
    setPage(1)
  }

  async function handleDelete() {
    if (!deleteTarget) return
    setDeleting(true)
    setDeleteError(null)
    try {
      const token = getToken()
      const res = await fetch(`${API_BASE}/api/currencies/${deleteTarget.id}`, {
        method: 'DELETE',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        setDeleteError(data?.message ?? 'Failed to remove currency.')
        return
      }
      setDeleteTarget(null)
      // Go back a page if we just deleted the last item on a non-first page
      const newPage = currencies.length === 1 && page > 1 ? page - 1 : page
      if (newPage === page) {
        fetchCurrencies(page, search, sortKey, sortDir)
      } else {
        setPage(newPage)
      }
    } catch {
      setDeleteError('Unable to reach the server.')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="p-6 space-y-5">
      <div>
        <h2 className="text-xl font-bold text-slate-900 tracking-tight">Currency Management</h2>
        <p className="text-[13px] text-slate-500 mt-0.5">Manage currencies and exchange rates</p>
      </div>

      {/* Fetch error */}
      {fetchError && (
        <div className="flex items-center gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3">
          <AlertCircle size={15} className="text-red-500 shrink-0" />
          <p data-testid="currencies-fetch-error" className="text-[13px] text-red-700 flex-1">{fetchError}</p>
          <button
            data-testid="currencies-fetch-retry"
            onClick={() => fetchCurrencies(page, search, sortKey, sortDir)}
            className="text-[12px] font-semibold text-red-700 underline underline-offset-2 hover:text-red-800"
          >
            Retry
          </button>
        </div>
      )}

      <CurrenciesTable
        currencies={currencies}
        loading={loadingCurrencies}
        // Search
        searchInput={searchInput}
        onSearchChange={setSearchInput}
        // Sort
        sortKey={sortKey}
        sortDir={sortDir}
        onSortChange={handleSortChange}
        // Pagination
        page={page}
        total={total}
        lastPage={lastPage}
        perPage={PER_PAGE}
        onPageChange={setPage}
        // Actions
        onAdd={canCreate ? () => router.push('/currencies/add') : undefined}
        onEdit={canEdit ? currency => router.push(`/currencies/edit?id=${currency.id}`) : undefined}
        onDelete={canDelete ? currency => { setDeleteError(null); setDeleteTarget(currency) } : undefined}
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
            <h3 className="text-[15px] font-semibold text-slate-800">Remove Currency</h3>
            <p className="text-[13px] text-slate-500 mt-1.5 leading-snug">
              Are you sure you want to remove{' '}
              <span className="font-semibold text-slate-700">
                {deleteTarget.name}
              </span>?
              This action cannot be undone.
            </p>

            {deleteError && (
              <div data-testid="currencies-delete-error" className="mt-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5">
                <AlertCircle size={13} className="text-red-500 mt-0.5 shrink-0" />
                <p className="text-[12px] text-red-700">{deleteError}</p>
              </div>
            )}

            <div className="flex gap-2 mt-5">
              <button
                data-testid="currencies-delete-cancel"
                onClick={() => { setDeleteTarget(null); setDeleteError(null) }}
                disabled={deleting}
                className="flex-1 h-9 text-[13px] font-medium text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50 transition-all disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                data-testid="currencies-delete-confirm"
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
