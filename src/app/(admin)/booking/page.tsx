'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { CalendarDays, CheckCircle2, XCircle, Ban, AlertCircle } from 'lucide-react'
import BookingsTable from '@/components/booking/BookingsTable'
import type { ApiBooking } from '@/components/booking/BookingTypes'
import { BookingStatus } from '@/components/booking/BookingTypes'
import { API_BASE, getToken } from '@/lib/auth'
import { usePermission } from '@/hooks/usePermission'

const PER_PAGE = 10

export type BookingFilter = 'all' | 'scheduled' | 'consumed' | 'cancelled'
export type BookingSortKey = 'id' | 'program_name' | 'company_name' | 'property_name' | 'start_date' | 'end_date' | 'status'
export type BookingSortDir = 'asc' | 'desc'

const FILTER_STATUS: Record<BookingFilter, number | null> = {
  all: null,
  scheduled: BookingStatus.SCHEDULED,
  consumed: BookingStatus.CONSUMED,
  cancelled: BookingStatus.CANCELLED,
}

export default function BookingPage() {
  const router = useRouter()
  const canCreate = usePermission('booking.create')
  const canEdit   = usePermission('booking.edit')

  const [bookings, setBookings] = useState<ApiBooking[]>([])
  const [loadingBookings, setLoadingBookings] = useState(true)
  const [fetchError, setFetchError] = useState<string | null>(null)

  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [lastPage, setLastPage] = useState(1)
  const [stats, setStats] = useState({ scheduled: 0, consumed: 0, cancelled: 0 })

  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<BookingFilter>('all')
  const [sortKey, setSortKey] = useState<BookingSortKey>('id')
  const [sortDir, setSortDir] = useState<BookingSortDir>('desc')

  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)

  function buildParams(p: number, s: string, f: BookingFilter, sk: BookingSortKey, sd: BookingSortDir) {
    const params = new URLSearchParams({
      page: String(p),
      per_page: String(PER_PAGE),
      sort_by: sk,
      sort_dir: sd,
    })
    if (s) params.set('search', s)
    const status = FILTER_STATUS[f]
    if (status !== null) params.set('status', String(status))
    return params
  }

  const fetchBookings = useCallback(async (
    p: number, s: string, f: BookingFilter, sk: BookingSortKey, sd: BookingSortDir
  ) => {
    setLoadingBookings(true)
    setFetchError(null)
    try {
      const token = getToken()
      const params = buildParams(p, s, f, sk, sd)
      const res = await fetch(`${API_BASE}/api/events?${params}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      const data = await res.json()
      if (!res.ok) {
        setFetchError(data?.message ?? 'Failed to load bookings.')
        return
      }
      const list: ApiBooking[] = Array.isArray(data) ? data : (data.data ?? data.events ?? [])
      const serverTotal = data.meta?.total ?? data.total ?? list.length
      const serverLastPage = data.meta?.last_page ?? data.last_page ?? 1

      setBookings(list)
      setTotal(serverTotal)
      setLastPage(serverLastPage)
      if (data.stats) setStats({
        scheduled: data.stats.scheduled ?? 0,
        consumed: data.stats.consumed ?? 0,
        cancelled: data.stats.cancelled ?? 0,
      })
    } catch {
      setFetchError('Unable to reach the server.')
    } finally {
      setLoadingBookings(false)
    }
  }, [])

  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1)
      setSearch(searchInput)
    }, 350)
    return () => clearTimeout(timer)
  }, [searchInput])

  const didMount = useRef(false)
  useEffect(() => {
    if (!didMount.current) { didMount.current = true }
    fetchBookings(page, search, filter, sortKey, sortDir)
  }, [page, search, filter, sortKey, sortDir, fetchBookings])

  function handleFilterChange(f: BookingFilter) {
    setFilter(f)
    setPage(1)
  }

  function handleSortChange(sk: BookingSortKey, sd: BookingSortDir) {
    setSortKey(sk)
    setSortDir(sd)
    setPage(1)
  }

  async function handleExport() {
    setExporting(true)
    setExportError(null)
    try {
      const token = getToken()
      const params = buildParams(1, search, filter, sortKey, sortDir)
      params.set('per_page', '99999')
      const res = await fetch(`${API_BASE}/api/events?${params}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setExportError('Export failed. Please try again.')
        return
      }
      const list: ApiBooking[] = Array.isArray(data) ? data : (data.data ?? data.events ?? [])
      const headers = ['ID', 'Program Name', 'Company', 'Property', 'Start Date', 'End Date', 'Status']
      const rows = list.map(b => [
        b.id, b.program_name ?? '', b.company_name ?? '', b.property_name ?? '',
        b.start_date ?? '', b.end_date ?? '', String(b.status),
      ])
      const csv = [headers, ...rows]
        .map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(','))
        .join('\n')
      const blob = new Blob([csv], { type: 'text/csv' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'bookings.csv'
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      setTimeout(() => URL.revokeObjectURL(url), 30_000)
    } catch {
      setExportError('Export failed. Please try again.')
    } finally {
      setExporting(false)
    }
  }

  const statCards = [
    { key: 'all' as const, label: 'Total', value: total, icon: CalendarDays, bg: 'bg-blue-50', color: 'text-blue-600' },
    { key: 'scheduled' as const, label: 'Scheduled', value: stats.scheduled, icon: CheckCircle2, bg: 'bg-blue-50', color: 'text-blue-600' },
    { key: 'consumed' as const, label: 'Consumed', value: stats.consumed, icon: XCircle, bg: 'bg-emerald-50', color: 'text-emerald-600' },
    { key: 'cancelled' as const, label: 'Cancelled', value: stats.cancelled, icon: Ban, bg: 'bg-red-50', color: 'text-red-500' },
  ]

  return (
    <div className="p-6 space-y-5">
      <div>
        <h2 className="text-xl font-bold text-slate-900 tracking-tight">Booking</h2>
        <p className="text-[13px] text-slate-500 mt-0.5">Manage booking records</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {statCards.map(({ key, label, value, icon: Icon, bg, color }) => (
          <button
            key={key}
            data-testid={`booking-stat-${key}`}
            onClick={() => handleFilterChange(key)}
            className={`bg-white rounded-xl border shadow-sm px-5 py-4 flex items-center gap-4 text-left transition-all hover:shadow-md ${
              filter === key
                ? 'border-blue-400 ring-2 ring-blue-100'
                : 'border-slate-200/60 hover:border-slate-300'
            }`}
          >
            <div className={`p-2 rounded-lg ${bg} shrink-0`}>
              <Icon size={16} className={color} />
            </div>
            <div>
              <p className="text-2xl font-bold text-slate-900 leading-none">
                {loadingBookings ? (
                  <span className="inline-block w-6 h-5 bg-slate-100 rounded animate-pulse" />
                ) : value}
              </p>
              <p className="text-[12px] text-slate-500 mt-1">{label}</p>
            </div>
          </button>
        ))}
      </div>

      {/* Fetch error */}
      {fetchError && (
        <div className="flex items-center gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3">
          <AlertCircle size={15} className="text-red-500 shrink-0" />
          <p data-testid="booking-fetch-error" className="text-[13px] text-red-700 flex-1">{fetchError}</p>
          <button
            data-testid="booking-fetch-retry"
            onClick={() => fetchBookings(page, search, filter, sortKey, sortDir)}
            className="text-[12px] font-semibold text-red-700 underline underline-offset-2 hover:text-red-800"
          >
            Retry
          </button>
        </div>
      )}

      <BookingsTable
        bookings={bookings}
        loading={loadingBookings}
        searchInput={searchInput}
        onSearchChange={setSearchInput}
        filter={filter}
        onFilterChange={handleFilterChange}
        sortKey={sortKey}
        sortDir={sortDir}
        onSortChange={handleSortChange}
        page={page}
        total={total}
        lastPage={lastPage}
        perPage={PER_PAGE}
        onPageChange={setPage}
        counts={{
          all: stats.scheduled + stats.consumed + stats.cancelled,
          scheduled: stats.scheduled,
          consumed: stats.consumed,
          cancelled: stats.cancelled,
        }}
        exporting={exporting}
        exportError={exportError}
        onExport={handleExport}
        onAdd={canCreate ? () => router.push('/booking/add') : undefined}
        onEdit={canEdit ? booking => router.push(`/booking/edit?id=${booking.id}`) : undefined}
        onPickup={canEdit ? booking => router.push(`/booking/pickup?id=${booking.id}`) : undefined}
        onAccountUpdate={canEdit ? booking => router.push(`/booking/account-update?id=${booking.id}`) : undefined}
        onCancel={canEdit ? booking => router.push(`/booking/cancel?id=${booking.id}`) : undefined}
      />
    </div>
  )
}
