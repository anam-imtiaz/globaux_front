'use client'

import { useEffect, useState } from 'react'
import { Search, UserPlus, MoreHorizontal, Download, ChevronUp, ChevronDown, ArrowUpDown, ChevronLeft, ChevronRight } from 'lucide-react'
import clsx from 'clsx'
import type { ApiUser } from './UserModal'
import { API_BASE, getToken } from '@/lib/auth'
import type { UserFilter, UserSortDir, UserSortKey } from '@/app/(admin)/users/page'

// Maps the table's sort keys to the API's sort_by columns — shared by the
// list fetch and the export so both use the same order.
export const SORT_FIELD_MAP: Record<UserSortKey, string> = {
  id: 'id',
  name: 'first_name',
  email: 'email',
  status: 'status',
  joined: 'created_at',
}

const AVATAR_COLORS = [
  'bg-blue-500', 'bg-violet-500', 'bg-emerald-500', 'bg-amber-500',
  'bg-pink-500', 'bg-teal-500', 'bg-indigo-500', 'bg-rose-500',
]

function getInitials(firstName: string, lastName: string) {
  return `${firstName[0] ?? ''}${lastName[0] ?? ''}`.toUpperCase()
}

function getColor(id: number) {
  return AVATAR_COLORS[id % AVATAR_COLORS.length]
}

const statusStyle = {
  active: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
  inactive: 'bg-slate-100 text-slate-500 ring-1 ring-slate-200',
} as const

function fmt(d?: string) {
  if (!d) return '—'
  return new Date(d).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
}

const FILTERS: UserFilter[] = ['all', 'active', 'inactive']

interface Props {
  users: ApiUser[]
  loading: boolean
  searchInput: string
  onSearchChange: (v: string) => void
  filter: UserFilter
  filterCounts: { all: number; active: number; inactive: number }
  onFilterChange: (f: UserFilter) => void
  sortKey: UserSortKey
  sortDir: UserSortDir
  onSortChange: (key: UserSortKey, dir: UserSortDir) => void
  page: number
  total: number
  lastPage: number
  perPage: number
  onPageChange: (page: number) => void
  onAdd?: () => void
  onEdit?: (user: ApiUser) => void
  onDelete?: (user: ApiUser) => void
}

function SortIcon({ active, dir }: { active: boolean; dir: UserSortDir }) {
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

export default function UsersTable({
  users, loading,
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

  function handleSortClick(key: UserSortKey) {
    onSortChange(key, sortKey === key && sortDir === 'asc' ? 'desc' : 'asc')
  }

  async function handleExport() {
    setExporting(true)
    setExportError(null)
    try {
      const token = getToken()
      const params = new URLSearchParams()
      if (searchInput) params.set('search', searchInput)
      params.set('sort_by', SORT_FIELD_MAP[sortKey])
      params.set('sort_dir', sortDir)
      const query = params.size ? `?${params.toString()}` : ''
      const res = await fetch(`${API_BASE}/api/users/export${query}`, {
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

  function SortableTh({ label, sk, className }: { label: string; sk: UserSortKey; className?: string }) {
    return (
      <th className={clsx(thBase, className)}>
        <button
          data-testid={`users-sort-${sk}`}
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
            data-testid="users-search"
            type="text"
            placeholder="Search users…"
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
              data-testid={`users-filter-${f}`}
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
            <span data-testid="users-export-error" className="text-[12px] text-red-600">{exportError}</span>
          )}
          <button
            data-testid="users-export"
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
              data-testid="users-add"
              onClick={onAdd}
              className="flex items-center gap-1.5 px-3.5 h-8 bg-blue-600 hover:bg-blue-700 text-white text-[13px] font-medium rounded-lg transition-colors shrink-0"
            >
              <UserPlus size={14} />
              Add User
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
              <SortableTh label="User" sk="name" />
              <SortableTh label="Email Address" sk="email" className="hidden md:table-cell" />
              <th className={clsx(thBase)}>Status</th>
              <th className={clsx(thBase, 'hidden xl:table-cell')}>Joined</th>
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
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-slate-100 animate-pulse shrink-0" />
                      <div className="w-28 h-3 bg-slate-100 rounded animate-pulse" />
                    </div>
                  </td>
                  <td className="px-5 py-3.5 hidden md:table-cell">
                    <div className="w-36 h-3 bg-slate-100 rounded animate-pulse" />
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
            ) : users.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-5 py-14 text-center text-[13px] text-slate-400">
                  {searchInput || filter !== 'all' ? 'No users match your search.' : 'No users yet. Add one to get started.'}
                </td>
              </tr>
            ) : users.map(user => (
              <tr
                key={user.id}
                data-testid={`users-row-${user.id}`}
                className="border-b border-slate-50 hover:bg-slate-50/60 transition-colors"
                onClick={() => setMenu(null)}
              >
                <td className="px-5 py-3.5 hidden md:table-cell">
                  <span className="text-[12px] font-mono text-slate-400">#{user.id}</span>
                </td>

                <td className="px-5 py-3.5">
                  <div className="flex items-center gap-3">
                    <div className={clsx('w-8 h-8 rounded-lg flex items-center justify-center text-white text-[11px] font-bold shrink-0', getColor(user.id))}>
                      {getInitials(user.first_name, user.last_name)}
                    </div>
                    <p className="text-[13px] font-semibold text-slate-800 leading-tight truncate">
                      {user.first_name} {user.last_name}
                    </p>
                  </div>
                </td>

                <td className="px-5 py-3.5 text-[13px] text-slate-500 hidden md:table-cell">
                  {user.email}
                </td>

                <td className="px-5 py-3.5">
                  <span className={clsx(
                    'text-[11px] font-semibold px-2.5 py-1 rounded-full capitalize',
                    statusStyle[user.status as keyof typeof statusStyle] ?? 'bg-slate-100 text-slate-500 ring-1 ring-slate-200'
                  )}>
                    {user.status}
                  </span>
                </td>

                <td className="px-5 py-3.5 text-[12px] text-slate-400 hidden xl:table-cell">
                  {fmt(user.created_at)}
                </td>

                <td className="px-3 py-3.5">
                  <div className="relative" onClick={e => e.stopPropagation()}>
                    {(onEdit || onDelete) && (
                      <>
                        <button
                          data-testid={`users-row-${user.id}-menu`}
                          onClick={e => {
                            if (menu !== null && menu.id === user.id) { setMenu(null); return }
                            const r = e.currentTarget.getBoundingClientRect()
                            setMenu({ id: user.id, x: r.right, y: r.bottom })
                          }}
                          className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition-colors"
                        >
                          <MoreHorizontal size={15} />
                        </button>
                        {menu !== null && menu.id === user.id && (
                          <div
                            style={{ position: 'fixed', top: menu.y + 4, left: menu.x - 144 }}
                            className="w-36 bg-white rounded-xl border border-slate-200 shadow-xl z-50 py-1 overflow-hidden"
                          >
                            {onEdit && (
                              <button
                                data-testid={`users-row-${user.id}-edit`}
                                onClick={() => { setMenu(null); onEdit(user) }}
                                className="w-full text-left px-4 py-2 text-[13px] text-slate-700 hover:bg-slate-50 transition-colors"
                              >
                                Edit details
                              </button>
                            )}
                            {onDelete && (
                              <button
                                data-testid={`users-row-${user.id}-delete`}
                                onClick={() => { setMenu(null); onDelete(user) }}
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
            {total === 0 ? '0 users' : `Showing ${from}–${to} of ${total} users`}
          </p>

          {lastPage > 1 && (
            <div className="flex items-center gap-1">
              <button
                data-testid="users-prev-page"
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
                      data-testid={`users-page-${n}`}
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
                data-testid="users-next-page"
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
