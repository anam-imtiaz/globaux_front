'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Users, UserCheck, UserX, Trash2, AlertCircle } from 'lucide-react'
import UsersTable, { SORT_FIELD_MAP } from '@/components/users/UsersTable'
import type { ApiUser } from '@/components/users/UserModal'
import { API_BASE, getToken } from '@/lib/auth'
import { usePermission } from '@/hooks/usePermission'

const PER_PAGE = 10

export type UserFilter = 'all' | 'active' | 'inactive'
export type UserSortKey = 'id' | 'name' | 'email' | 'status' | 'joined'
export type UserSortDir = 'asc' | 'desc'

export default function UsersPage() {
  const router = useRouter()
  const canCreate = usePermission('users.create')
  const canEdit   = usePermission('users.edit')
  const canDelete = usePermission('users.delete')

  const [users, setUsers] = useState<ApiUser[]>([])
  const [loadingUsers, setLoadingUsers] = useState(true)
  const [fetchError, setFetchError] = useState<string | null>(null)

  // Pagination meta from server
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [lastPage, setLastPage] = useState(1)
  const [filterCounts, setFilterCounts] = useState({ all: 0, active: 0, inactive: 0 })

  // Server-side filter / sort / search
  const [searchInput, setSearchInput] = useState('')   // raw input value (immediate)
  const [search, setSearch] = useState('')             // debounced — triggers fetch
  const [filter, setFilter] = useState<UserFilter>('all')
  const [sortKey, setSortKey] = useState<UserSortKey>('name')
  const [sortDir, setSortDir] = useState<UserSortDir>('asc')

  // Delete
  const [deleteTarget, setDeleteTarget] = useState<ApiUser | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const fetchUsers = useCallback(async (
    p: number, s: string, f: UserFilter, sk: UserSortKey, sd: UserSortDir
  ) => {
    setLoadingUsers(true)
    setFetchError(null)
    try {
      const token = getToken()
      const params = new URLSearchParams({
        page: String(p),
        per_page: String(PER_PAGE),
        sort_by: SORT_FIELD_MAP[sk],
        sort_dir: sd,
      })
      if (s) params.set('search', s)
      if (f !== 'all') params.set('status', f)

      const res = await fetch(`${API_BASE}/api/users?${params}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      const data = await res.json()
      if (!res.ok) {
        setFetchError(data?.message ?? 'Failed to load users.')
        return
      }

      const list: ApiUser[] = Array.isArray(data) ? data : (data.data ?? data.users ?? [])
      // Laravel's paginated resource response nests these under `meta`;
      // fall back to a flat shape for any endpoint/mocks that don't wrap it.
      const serverTotal = data.meta?.total ?? data.total ?? list.length
      const serverLastPage = data.meta?.last_page ?? data.last_page ?? 1

      setUsers(list)
      setTotal(serverTotal)
      setLastPage(serverLastPage)
      setFilterCounts({
        all: serverTotal,
        active: data.total_active ?? 0,
        inactive: data.total_inactive ?? 0,
      })
    } catch {
      setFetchError('Unable to reach the server.')
    } finally {
      setLoadingUsers(false)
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
    fetchUsers(page, search, filter, sortKey, sortDir)
  }, [page, search, filter, sortKey, sortDir, fetchUsers])

  function handleFilterChange(f: UserFilter) {
    setFilter(f)
    setPage(1)
  }

  function handleSortChange(sk: UserSortKey, sd: UserSortDir) {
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
      const res = await fetch(`${API_BASE}/api/users/${deleteTarget.id}`, {
        method: 'DELETE',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        setDeleteError(data?.message ?? 'Failed to remove user.')
        return
      }
      setDeleteTarget(null)
      // Go back a page if we just deleted the last item on a non-first page
      const newPage = users.length === 1 && page > 1 ? page - 1 : page
      if (newPage === page) {
        fetchUsers(page, search, filter, sortKey, sortDir)
      } else {
        setPage(newPage)
      }
    } catch {
      setDeleteError('Unable to reach the server.')
    } finally {
      setDeleting(false)
    }
  }

  const stats = [
    { label: 'Total', value: total, icon: Users, bg: 'bg-blue-50', color: 'text-blue-600' },
    { label: 'Active', value: filterCounts.active, icon: UserCheck, bg: 'bg-emerald-50', color: 'text-emerald-600' },
    { label: 'Inactive', value: filterCounts.inactive, icon: UserX, bg: 'bg-slate-100', color: 'text-slate-500' },
  ]

  return (
    <div className="p-6 space-y-5">
      <div>
        <h2 className="text-xl font-bold text-slate-900 tracking-tight">User Management</h2>
        <p className="text-[13px] text-slate-500 mt-0.5">Manage users, roles, and access</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-4">
        {stats.map(({ label, value, icon: Icon, bg, color }) => (
          <div key={label} className="bg-white rounded-xl border border-slate-200/60 shadow-sm px-5 py-4 flex items-center gap-4">
            <div className={`p-2 rounded-lg ${bg} shrink-0`}>
              <Icon size={16} className={color} />
            </div>
            <div>
              <p className="text-2xl font-bold text-slate-900 leading-none">
                {loadingUsers ? (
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
          <p data-testid="users-fetch-error" className="text-[13px] text-red-700 flex-1">{fetchError}</p>
          <button
            data-testid="users-fetch-retry"
            onClick={() => fetchUsers(page, search, filter, sortKey, sortDir)}
            className="text-[12px] font-semibold text-red-700 underline underline-offset-2 hover:text-red-800"
          >
            Retry
          </button>
        </div>
      )}

      <UsersTable
        users={users}
        loading={loadingUsers}
        // Search
        searchInput={searchInput}
        onSearchChange={setSearchInput}
        // Filter
        filter={filter}
        filterCounts={filterCounts}
        onFilterChange={handleFilterChange}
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
        onAdd={canCreate ? () => router.push('/users/add') : undefined}
        onEdit={canEdit ? user => router.push(`/users/edit?id=${user.id}`) : undefined}
        onDelete={canDelete ? user => { setDeleteError(null); setDeleteTarget(user) } : undefined}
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
            <h3 className="text-[15px] font-semibold text-slate-800">Remove User</h3>
            <p className="text-[13px] text-slate-500 mt-1.5 leading-snug">
              Are you sure you want to remove{' '}
              <span className="font-semibold text-slate-700">
                {deleteTarget.first_name} {deleteTarget.last_name}
              </span>?
              This action cannot be undone.
            </p>

            {deleteError && (
              <div data-testid="users-delete-error" className="mt-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5">
                <AlertCircle size={13} className="text-red-500 mt-0.5 shrink-0" />
                <p className="text-[12px] text-red-700">{deleteError}</p>
              </div>
            )}

            <div className="flex gap-2 mt-5">
              <button
                data-testid="users-delete-cancel"
                onClick={() => { setDeleteTarget(null); setDeleteError(null) }}
                disabled={deleting}
                className="flex-1 h-9 text-[13px] font-medium text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50 transition-all disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                data-testid="users-delete-confirm"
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
