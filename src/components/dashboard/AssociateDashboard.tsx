'use client'

import { useState, useEffect, useCallback, useMemo } from 'react'
import { Calendar, Clock, CheckCircle2, Users, RefreshCw, Building2, MapPin } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { API_BASE, getToken } from '@/lib/auth'
import type { ApiBooking } from '@/components/booking/BookingTypes'
import { BookingStatus } from '@/components/booking/BookingTypes'
import type { ApiLead } from '@/components/accounts/AccountTypes'
import type { DashboardStats } from '@/app/(admin)/dashboard/page'
import clsx from 'clsx'

function useAnimatedCounter(target: number, duration = 1200): number {
  const [value, setValue] = useState(0)

  useEffect(() => {
    let frame: number
    const start = performance.now()
    const animate = (now: number) => {
      const progress = Math.min((now - start) / duration, 1)
      const eased = 1 - Math.pow(1 - progress, 3)
      setValue(Math.round(eased * target))
      if (progress < 1) frame = requestAnimationFrame(animate)
    }
    frame = requestAnimationFrame(animate)
    return () => cancelAnimationFrame(frame)
  }, [target, duration])

  return value
}

function StatCard({
  label,
  value,
  sub,
  icon: Icon,
  accentFrom,
  accentTo,
  iconBg,
  iconColor,
}: {
  label: string
  value: number
  sub: string
  icon: React.ElementType
  accentFrom: string
  accentTo: string
  iconBg: string
  iconColor: string
}) {
  const count = useAnimatedCounter(value)
  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200/60 overflow-hidden">
      <div className="h-1" style={{ background: `linear-gradient(to right, ${accentFrom}, ${accentTo})` }} />
      <div className="p-5">
        <div className="flex items-center justify-between mb-4">
          <div className={clsx('p-2 rounded-lg', iconBg)}>
            <Icon size={17} className={iconColor} />
          </div>
        </div>
        <p className="text-[28px] font-bold text-brand-navy leading-none tracking-tight tabular-nums">{count}</p>
        <p className="text-[13px] font-medium text-slate-600 mt-1.5">{label}</p>
        <p className="text-[11px] text-slate-400 mt-1">{sub}</p>
      </div>
    </div>
  )
}

function SkeletonCard() {
  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200/60 overflow-hidden">
      <div className="h-1 bg-slate-100 animate-pulse" />
      <div className="p-5 space-y-3">
        <div className="w-9 h-9 rounded-lg bg-slate-100 animate-pulse" />
        <div className="w-16 h-7 rounded-lg bg-slate-100 animate-pulse" />
        <div className="w-24 h-3.5 rounded-full bg-slate-100 animate-pulse" />
        <div className="w-32 h-3 rounded-full bg-slate-100 animate-pulse" />
      </div>
    </div>
  )
}

function statusLabel(status: number): { label: string; className: string } {
  if (status === BookingStatus.SCHEDULED) return { label: 'Scheduled', className: 'bg-blue-50 text-blue-600' }
  if (status === BookingStatus.CANCELLED) return { label: 'Cancelled', className: 'bg-red-50 text-red-500' }
  return { label: 'Consumed', className: 'bg-emerald-50 text-emerald-600' }
}

function formatDate(d?: string | null) {
  if (!d) return '—'
  return new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

function UpcomingBookings({ bookings, loading }: { bookings: ApiBooking[]; loading: boolean }) {
  const upcoming = bookings
    .filter(b => b.status === BookingStatus.SCHEDULED)
    .sort((a, b) => new Date(a.start_date ?? a.booking_date ?? '').getTime() - new Date(b.start_date ?? b.booking_date ?? '').getTime())
    .slice(0, 8)

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200/60 overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Calendar size={15} className="text-brand-navy" />
          <h3 className="text-[13px] font-semibold text-brand-navy">Upcoming Bookings</h3>
        </div>
        <span className="text-[11px] text-slate-400 font-medium">{upcoming.length} scheduled</span>
      </div>

      {loading ? (
        <div className="divide-y divide-slate-100">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="px-5 py-3.5 flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-slate-100 animate-pulse flex-shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="h-3.5 w-40 rounded-full bg-slate-100 animate-pulse" />
                <div className="h-3 w-28 rounded-full bg-slate-100 animate-pulse" />
              </div>
              <div className="h-5 w-16 rounded-full bg-slate-100 animate-pulse" />
            </div>
          ))}
        </div>
      ) : upcoming.length === 0 ? (
        <div className="px-5 py-10 text-center">
          <Calendar size={28} className="text-slate-200 mx-auto mb-2" />
          <p className="text-[13px] text-slate-400">No upcoming bookings</p>
        </div>
      ) : (
        <div className="divide-y divide-slate-100">
          {upcoming.map(b => {
            const { label, className } = statusLabel(b.status)
            const date = b.start_date ?? b.booking_date
            return (
              <div key={b.id} className="px-5 py-3.5 flex items-center gap-3 hover:bg-slate-50/70 transition-colors">
                <div className="w-8 h-8 rounded-lg bg-brand-navy/[0.07] flex items-center justify-center flex-shrink-0">
                  <Calendar size={14} className="text-brand-navy" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[13px] font-medium text-slate-800 truncate">{b.title}</p>
                  <div className="flex items-center gap-2 mt-0.5">
                    {b.location && (
                      <span className="flex items-center gap-1 text-[11px] text-slate-400">
                        <MapPin size={10} />
                        {b.location}
                      </span>
                    )}
                    {date && (
                      <span className="text-[11px] text-slate-400">{formatDate(date)}</span>
                    )}
                  </div>
                </div>
                <span className={clsx('text-[10px] font-semibold px-2 py-0.5 rounded-full flex-shrink-0', className)}>
                  {label}
                </span>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

function MyAccounts({ leads, loading }: { leads: ApiLead[]; loading: boolean }) {
  const recent = leads.slice(0, 8)

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200/60 overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Users size={15} className="text-brand-navy" />
          <h3 className="text-[13px] font-semibold text-brand-navy">My Accounts</h3>
        </div>
        <span className="text-[11px] text-slate-400 font-medium">{leads.length} total</span>
      </div>

      {loading ? (
        <div className="divide-y divide-slate-100">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="px-5 py-3.5 flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-slate-100 animate-pulse flex-shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="h-3.5 w-36 rounded-full bg-slate-100 animate-pulse" />
                <div className="h-3 w-20 rounded-full bg-slate-100 animate-pulse" />
              </div>
              <div className="h-5 w-14 rounded-full bg-slate-100 animate-pulse" />
            </div>
          ))}
        </div>
      ) : recent.length === 0 ? (
        <div className="px-5 py-10 text-center">
          <Building2 size={28} className="text-slate-200 mx-auto mb-2" />
          <p className="text-[13px] text-slate-400">No accounts assigned</p>
        </div>
      ) : (
        <div className="divide-y divide-slate-100">
          {recent.map(lead => {
            const status = lead.lead_status?.title ?? 'Unknown'
            const statusColor = lead.lead_status?.color_code
            const name = lead.company_title ?? lead.account_name ?? 'Unnamed Account'
            return (
              <div key={lead.id} className="px-5 py-3.5 flex items-center gap-3 hover:bg-slate-50/70 transition-colors">
                <div className="w-8 h-8 rounded-lg bg-violet-50 flex items-center justify-center flex-shrink-0">
                  <Building2 size={14} className="text-violet-600" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[13px] font-medium text-slate-800 truncate">{name}</p>
                  {lead.contact_name && (
                    <p className="text-[11px] text-slate-400 mt-0.5 truncate">{lead.contact_name}</p>
                  )}
                </div>
                <span
                  className="text-[10px] font-semibold px-2 py-0.5 rounded-full flex-shrink-0"
                  style={statusColor
                    ? { backgroundColor: `${statusColor}18`, color: statusColor }
                    : undefined
                  }
                >
                  {status}
                </span>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

export default function AssociateDashboard() {
  const { user } = useAuth()
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [updatedLabel, setUpdatedLabel] = useState('just now')
  const [bookings, setBookings] = useState<ApiBooking[]>([])
  const [leads, setLeads] = useState<ApiLead[]>([])
  const [stats, setStats] = useState<DashboardStats | null>(null)
  const [totalBookings, setTotalBookings] = useState<number | null>(null)

  const loadData = useCallback(async () => {
    const token = getToken()
    const headers: HeadersInit = token ? { Authorization: `Bearer ${token}` } : {}
    try {
      const [bRes, lRes, sRes] = await Promise.all([
        fetch(`${API_BASE}/api/events`, { headers }),
        fetch(`${API_BASE}/api/leads?per_page=1000`, { headers }),
        fetch(`${API_BASE}/api/dashboard/stats`, { headers }),
      ])
      const [bData, lData, sData] = await Promise.all([bRes.json(), lRes.json(), sRes.json()])
      const bookingList: ApiBooking[] = Array.isArray(bData) ? bData : (bData.events ?? bData.data ?? [])
      setBookings(bookingList)
      setTotalBookings(bData.meta?.total ?? bData.total ?? null)
      setLeads(Array.isArray(lData) ? lData : (lData.data ?? lData.leads ?? []))
      setStats(sRes.ok ? (sData.data ?? sData) : null)
    } catch {
      // keep empty state on error
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { loadData() }, [loadData])

  const handleRefresh = async () => {
    if (refreshing) return
    setRefreshing(true)
    setLoading(true)
    await loadData()
    setRefreshing(false)
    setUpdatedLabel('just now')
  }

  const { scheduled, consumed, activeLeads } = useMemo(() => ({
    scheduled: bookings.filter(b => b.status === BookingStatus.SCHEDULED),
    consumed: bookings.filter(b => b.status !== BookingStatus.SCHEDULED && b.status !== BookingStatus.CANCELLED),
    activeLeads: leads.filter(l => (l.lead_status?.title ?? '').toLowerCase() === 'active'),
  }), [bookings, leads])

  const totalCount = totalBookings ?? stats?.total_bookings ?? bookings.length
  const scheduledCount = stats?.scheduled_bookings ?? scheduled.length
  const consumedCount = stats?.consumed_bookings ?? consumed.length
  const activeCount = stats?.active_accounts ?? activeLeads.length

  const firstName = (user?.first_name as string | undefined) ?? user?.name?.split(' ')[0] ?? 'there'
  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'

  const today = new Date().toLocaleDateString('en-US', {
    weekday: 'long', month: 'long', day: 'numeric', year: 'numeric',
  })

  return (
    <div className="p-6 space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-brand-navy tracking-tight">
            {greeting}, {firstName} 👋
          </h2>
          <p className="text-[13px] text-slate-400 mt-0.5">
            {today} · Updated {updatedLabel}
          </p>
        </div>
        <button
          onClick={handleRefresh}
          disabled={refreshing}
          className="w-9 h-9 flex items-center justify-center rounded-lg
            text-slate-400 hover:text-brand-navy hover:bg-brand-navy/[0.07]
            active:bg-brand-navy/[0.13] active:scale-[0.92]
            disabled:opacity-40 disabled:cursor-not-allowed
            transition-all duration-150
            focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-navy/30"
        >
          <RefreshCw size={15} className={refreshing ? 'animate-spin' : 'transition-transform hover:rotate-12'} />
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => <SkeletonCard key={i} />)
        ) : (
          <>
            <StatCard
              label="My Bookings"
              value={totalCount}
              sub="All time bookings"
              icon={Calendar}
              accentFrom="#1d3572"
              accentTo="#2a4fa3"
              iconBg="bg-[#1d3572]/[0.08]"
              iconColor="text-brand-navy"
            />
            <StatCard
              label="Scheduled"
              value={scheduledCount}
              sub="Upcoming events"
              icon={Clock}
              accentFrom="#3b82f6"
              accentTo="#2563eb"
              iconBg="bg-blue-50"
              iconColor="text-blue-600"
            />
            <StatCard
              label="Consumed"
              value={consumedCount}
              sub="Completed events"
              icon={CheckCircle2}
              accentFrom="#10b981"
              accentTo="#14b8a6"
              iconBg="bg-emerald-50"
              iconColor="text-emerald-600"
            />
            <StatCard
              label="Active Accounts"
              value={activeCount}
              sub={`${leads.length} total accounts`}
              icon={Users}
              accentFrom="#8b5cf6"
              accentTo="#7c3aed"
              iconBg="bg-violet-50"
              iconColor="text-violet-600"
            />
          </>
        )}
      </div>

      {/* Upcoming bookings + My accounts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <UpcomingBookings bookings={bookings} loading={loading} />
        <MyAccounts leads={leads} loading={loading} />
      </div>
    </div>
  )
}
