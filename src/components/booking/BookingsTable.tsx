'use client'

import {
  Search, Plus, Download, ChevronUp, ChevronDown, ArrowUpDown,
  ChevronLeft, ChevronRight, Pencil, FileText, Receipt, Ban,
} from 'lucide-react'
import clsx from 'clsx'
import type { ApiBooking } from './BookingTypes'
import { bookingStatusLabel } from './BookingTypes'
import type { BookingFilter, BookingSortDir, BookingSortKey } from '@/app/(admin)/booking/page'

function statusStyle(s: number) {
  if (s === 1) return 'bg-blue-50 text-blue-700 ring-1 ring-blue-200'
  if (s === 99) return 'bg-red-50 text-red-600 ring-1 ring-red-200'
  return 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
}

function ordinalSuffix(day: number) {
  if (day % 10 === 1 && day % 100 !== 11) return 'st'
  if (day % 10 === 2 && day % 100 !== 12) return 'nd'
  if (day % 10 === 3 && day % 100 !== 13) return 'rd'
  return 'th'
}

function fmtDate(d?: string | null) {
  if (!d) return '—'
  const date = new Date(d)
  const day = date.getDate()
  const month = date.toLocaleDateString('en-US', { month: 'short' })
  const year = date.getFullYear()
  return `${day}${ordinalSuffix(day)} ${month}, ${year}`
}

const FILTERS: BookingFilter[] = ['all', 'scheduled', 'consumed', 'cancelled']

interface Props {
  bookings: ApiBooking[]
  loading: boolean
  searchInput: string
  onSearchChange: (v: string) => void
  filter: BookingFilter
  onFilterChange: (f: BookingFilter) => void
  sortKey: BookingSortKey
  sortDir: BookingSortDir
  onSortChange: (key: BookingSortKey, dir: BookingSortDir) => void
  page: number
  total: number
  lastPage: number
  perPage: number
  onPageChange: (page: number) => void
  counts: Record<BookingFilter, number>
  exporting: boolean
  exportError: string | null
  onExport: () => void
  onAdd?: () => void
  onEdit?: (booking: ApiBooking) => void
  onPickup?: (booking: ApiBooking) => void
  onAccountUpdate?: (booking: ApiBooking) => void
  onCancel?: (booking: ApiBooking) => void
}

function SortIcon({ active, dir }: { active: boolean; dir: BookingSortDir }) {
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

export default function BookingsTable({
  bookings, loading,
  searchInput, onSearchChange,
  filter, onFilterChange,
  sortKey, sortDir, onSortChange,
  page, total, lastPage, perPage, onPageChange,
  counts,
  exporting, exportError, onExport,
  onAdd, onEdit, onPickup, onAccountUpdate, onCancel,
}: Props) {
  function handleSortClick(key: BookingSortKey) {
    onSortChange(key, sortKey === key && sortDir === 'asc' ? 'desc' : 'asc')
  }

  const thBase = 'px-5 py-3 text-left text-[11px] font-semibold text-slate-400 uppercase tracking-wider whitespace-nowrap'

  function SortableTh({ label, sk, className }: { label: string; sk: BookingSortKey; className?: string }) {
    return (
      <th className={clsx(thBase, className)}>
        <button
          data-testid={`booking-sort-${sk}`}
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
  const hasActions = !!(onEdit || onPickup || onAccountUpdate || onCancel)

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200/60 overflow-hidden">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-3 px-5 py-4 border-b border-slate-100">
        <div className="relative flex-1 min-w-[200px] max-w-xs">
          <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            data-testid="booking-search"
            type="text"
            placeholder="Search bookings…"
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
              data-testid={`booking-filter-${f}`}
              onClick={() => onFilterChange(f)}
              className={clsx(
                'px-3 h-7 text-[12px] font-medium rounded-md capitalize transition-all',
                filter === f
                  ? 'bg-white text-slate-800 shadow-sm'
                  : 'text-slate-500 hover:text-slate-700'
              )}
            >
              {f} ({counts[f]})
            </button>
          ))}
        </div>

        <div className="ml-auto flex items-center gap-2">
          {exportError && (
            <span data-testid="booking-export-error" className="text-[12px] text-red-600">{exportError}</span>
          )}
          <button
            data-testid="booking-export"
            onClick={onExport}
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
              data-testid="booking-add"
              onClick={onAdd}
              className="flex items-center gap-1.5 px-3.5 h-8 bg-blue-600 hover:bg-blue-700 text-white text-[13px] font-medium rounded-lg transition-colors shrink-0"
            >
              <Plus size={14} />
              Add Booking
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
              <SortableTh label="Program Name" sk="program_name" />
              <SortableTh label="Company" sk="company_name" className="hidden lg:table-cell" />
              <th className={clsx(thBase, 'hidden xl:table-cell')}>Property</th>
              <SortableTh label="Start Date" sk="start_date" className="hidden lg:table-cell" />
              <th className={clsx(thBase, 'hidden xl:table-cell')}>End Date</th>
              <th className={thBase}>Status</th>
              {hasActions && <th className={clsx(thBase, 'w-40')} />}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              Array.from({ length: perPage }).map((_, i) => (
                <tr key={i} className="border-b border-slate-50">
                  <td className="px-5 py-3.5 hidden md:table-cell"><div className="w-8 h-3 bg-slate-100 rounded animate-pulse" /></td>
                  <td className="px-5 py-3.5"><div className="w-28 h-3 bg-slate-100 rounded animate-pulse" /></td>
                  <td className="px-5 py-3.5 hidden lg:table-cell"><div className="w-32 h-3 bg-slate-100 rounded animate-pulse" /></td>
                  <td className="px-5 py-3.5 hidden xl:table-cell"><div className="w-24 h-3 bg-slate-100 rounded animate-pulse" /></td>
                  <td className="px-5 py-3.5 hidden lg:table-cell"><div className="w-20 h-3 bg-slate-100 rounded animate-pulse" /></td>
                  <td className="px-5 py-3.5 hidden xl:table-cell"><div className="w-20 h-3 bg-slate-100 rounded animate-pulse" /></td>
                  <td className="px-5 py-3.5"><div className="w-16 h-5 bg-slate-100 rounded-full animate-pulse" /></td>
                  {hasActions && <td className="px-3 py-3.5" />}
                </tr>
              ))
            ) : bookings.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-5 py-14 text-center text-[13px] text-slate-400">
                  {searchInput || filter !== 'all' ? 'No bookings match your search.' : 'No bookings yet. Add one to get started.'}
                </td>
              </tr>
            ) : bookings.map(booking => (
              <tr
                key={booking.id}
                data-testid={`booking-row-${booking.id}`}
                className="border-b border-slate-50 hover:bg-slate-50/60 transition-colors"
              >
                <td className="px-5 py-3.5 hidden md:table-cell">
                  <span className="text-[12px] font-mono text-slate-400">#{booking.id}</span>
                </td>
                <td className="px-5 py-3.5">
                  <p className="text-[13px] font-semibold text-slate-800 leading-tight truncate max-w-[180px]">
                    {booking.program_name || booking.title || '—'}
                  </p>
                </td>
                <td className="px-5 py-3.5 hidden lg:table-cell">
                  <span className="text-[12px] text-slate-500 truncate max-w-[140px] block">{booking.company_name || '—'}</span>
                </td>
                <td className="px-5 py-3.5 hidden xl:table-cell">
                  <span className="text-[12px] text-slate-500 truncate max-w-[120px] block">{booking.property_name || '—'}</span>
                </td>
                <td className="px-5 py-3.5 hidden lg:table-cell">
                  <span className="text-[12px] text-slate-500 whitespace-nowrap">{fmtDate(booking.start_date)}</span>
                </td>
                <td className="px-5 py-3.5 hidden xl:table-cell">
                  <span className="text-[12px] text-slate-500 whitespace-nowrap">{fmtDate(booking.end_date)}</span>
                </td>
                <td className="px-5 py-3.5">
                  <span className={clsx('text-[11px] font-semibold px-2.5 py-1 rounded-full', statusStyle(booking.status))}>
                    {bookingStatusLabel(booking.status)}
                  </span>
                </td>
                {hasActions && (
                  <td className="px-3 py-3.5">
                    <div className="flex items-center justify-end gap-1.5">
                      {onPickup && (
                        <button data-testid={`booking-row-${booking.id}-pickup`} title="Pickup" onClick={() => onPickup(booking)}
                          className="w-7 h-7 flex items-center justify-center rounded-lg bg-purple-50 text-purple-600 hover:bg-purple-100 transition-colors">
                          <FileText size={13} />
                        </button>
                      )}
                      {onEdit && (
                        <button data-testid={`booking-row-${booking.id}-edit`} title="Edit" onClick={() => onEdit(booking)}
                          className="w-7 h-7 flex items-center justify-center rounded-lg bg-blue-50 text-blue-600 hover:bg-blue-100 transition-colors">
                          <Pencil size={13} />
                        </button>
                      )}
                      {onAccountUpdate && (
                        <button data-testid={`booking-row-${booking.id}-account-update`} title="Account Update" onClick={() => onAccountUpdate(booking)}
                          className="w-7 h-7 flex items-center justify-center rounded-lg bg-orange-50 text-orange-600 hover:bg-orange-100 transition-colors">
                          <Receipt size={13} />
                        </button>
                      )}
                      {onCancel && (
                        <button data-testid={`booking-row-${booking.id}-cancel`} title="Cancel" onClick={() => onCancel(booking)}
                          className="w-7 h-7 flex items-center justify-center rounded-lg bg-red-50 text-red-500 hover:bg-red-100 transition-colors">
                          <Ban size={13} />
                        </button>
                      )}
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Footer — pagination */}
      {!loading && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-t border-slate-100">
          <p className="text-[12px] text-slate-400 shrink-0">
            {total === 0 ? '0 bookings' : `Showing ${from}–${to} of ${total} bookings`}
          </p>

          {lastPage > 1 && (
            <div className="flex items-center gap-1">
              <button
                data-testid="booking-prev-page"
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
                    <span key={`e${i}`} className="w-7 h-7 flex items-center justify-center text-[12px] text-slate-400">…</span>
                  ) : (
                    <button
                      key={n}
                      data-testid={`booking-page-${n}`}
                      onClick={() => onPageChange(n as number)}
                      className={clsx(
                        'w-7 h-7 flex items-center justify-center rounded-lg text-[12px] font-medium transition-all',
                        page === n ? 'bg-brand-navy text-white shadow-sm' : 'border border-slate-200 text-slate-600 hover:bg-slate-50'
                      )}
                    >
                      {n}
                    </button>
                  )
              )}

              <button
                data-testid="booking-next-page"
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
