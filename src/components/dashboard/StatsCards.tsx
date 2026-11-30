'use client'

import { useEffect, useState } from 'react'
import { Calendar, Clock, CheckCircle2, Users, ArrowUpRight, ArrowDownRight } from 'lucide-react'
import clsx from 'clsx'
import { BookingStatus } from '@/components/booking/BookingTypes'
import type { ApiBooking } from '@/components/booking/BookingTypes'
import type { ApiLead } from '@/components/accounts/AccountTypes'
import type { DashboardStats } from '@/app/(admin)/dashboard/page'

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

function pct(value: number, total: number): number {
  if (total <= 0) return 0
  return Math.round((value / total) * 100)
}

interface StatCardDef {
  key: string
  label: string
  value: number
  sub: string
  percent: number
  icon: React.ElementType
  accentFrom: string
  accentTo: string
  iconBg: string
  iconColor: string
}

// Decorative trend bars under each card. Not tied to real historical data (the
// API doesn't expose a day-by-day series for these totals) — same idea as
// production's sparkline: a quiet visual cue, with the current period picked
// out in the card's accent color.
const TREND_BAR_HEIGHTS = [35, 50, 30, 60, 45, 65, 90]

function MiniTrend({ color }: { color: string }) {
  return (
    <div className="flex items-end gap-1 h-5 mt-4" aria-hidden="true">
      {TREND_BAR_HEIGHTS.map((h, i) => (
        <div
          key={i}
          className="flex-1 rounded-sm"
          style={{
            height: `${h}%`,
            backgroundColor: i === TREND_BAR_HEIGHTS.length - 1 ? color : `${color}20`,
          }}
        />
      ))}
    </div>
  )
}

function StatCard({
  def,
  selected,
  onClick,
}: {
  def: StatCardDef
  selected: boolean
  onClick: () => void
}) {
  const count = useAnimatedCounter(def.value)
  const Icon = def.icon
  const up = def.percent >= 0

  return (
    <div
      onClick={onClick}
      className={clsx(
        'bg-white rounded-xl shadow-sm border overflow-hidden cursor-pointer',
        'hover:shadow-lg hover:-translate-y-1',
        'active:translate-y-0 active:shadow-sm active:scale-[0.98]',
        'transition-all duration-200',
        selected
          ? 'border-brand-navy/40 ring-2 ring-brand-navy/20 shadow-md -translate-y-0.5'
          : 'border-slate-200/60 hover:border-slate-300/70'
      )}
    >
      <div className="h-1" style={{ background: `linear-gradient(to right, ${def.accentFrom}, ${def.accentTo})` }} />
      <div className="p-5">
        <div className="flex items-start justify-between mb-4">
          <div className={clsx('p-2 rounded-lg', def.iconBg)}>
            <Icon size={17} className={def.iconColor} />
          </div>
          <span
            className={clsx(
              'flex items-center gap-0.5 text-xs font-semibold px-2 py-1 rounded-full',
              up ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-500'
            )}
          >
            {up ? <ArrowUpRight size={11} /> : <ArrowDownRight size={11} />}
            {Math.abs(def.percent)}%
          </span>
        </div>

        <p className="text-[28px] font-bold text-brand-navy leading-none tracking-tight tabular-nums">{count}</p>
        <p className="text-[13px] font-medium text-slate-600 mt-1.5">{def.label}</p>
        <p className="text-[11px] text-slate-400 mt-1">{def.sub}</p>

        <MiniTrend color={def.accentTo} />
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

interface Props {
  bookings: ApiBooking[]
  leads: ApiLead[]
  loading: boolean
  stats: DashboardStats | null
}

export default function StatsCards({ bookings, leads, loading, stats }: Props) {
  const [selected, setSelected] = useState<string | null>(null)

  if (loading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => <SkeletonCard key={i} />)}
      </div>
    )
  }

  const scheduledLocal = bookings.filter(b => b.status === BookingStatus.SCHEDULED).length
  const consumedLocal = bookings.filter(b => b.status === BookingStatus.CONSUMED).length
  const cancelledLocal = bookings.filter(b => b.status === BookingStatus.CANCELLED).length
  const totalLocal = bookings.length
  const activeLocal = leads.filter(l => (l.lead_status?.title ?? '').toLowerCase() === 'active').length

  const totalCount = stats?.total_bookings ?? totalLocal
  const scheduledCount = stats?.scheduled_bookings ?? scheduledLocal
  const consumedCount = stats?.consumed_bookings ?? consumedLocal
  const activeCount = stats?.active_accounts ?? activeLocal
  const totalAccounts = stats?.total_accounts ?? leads.length

  const defs: StatCardDef[] = [
    {
      key: 'total',
      label: 'Total Bookings',
      value: totalCount,
      sub: `${cancelledLocal} cancelled · ${scheduledCount} scheduled`,
      percent: pct(scheduledCount, totalCount),
      icon: Calendar,
      accentFrom: '#1d3572',
      accentTo: '#2a4fa3',
      iconBg: 'bg-[#1d3572]/[0.08]',
      iconColor: 'text-brand-navy',
    },
    {
      key: 'scheduled',
      label: 'Scheduled',
      value: scheduledCount,
      sub: 'Upcoming events',
      percent: pct(scheduledCount, totalCount),
      icon: Clock,
      accentFrom: '#3b82f6',
      accentTo: '#2563eb',
      iconBg: 'bg-blue-50',
      iconColor: 'text-blue-600',
    },
    {
      key: 'consumed',
      label: 'Consumed',
      value: consumedCount,
      sub: 'Completed events',
      percent: pct(consumedCount, totalCount),
      icon: CheckCircle2,
      accentFrom: '#10b981',
      accentTo: '#14b8a6',
      iconBg: 'bg-emerald-50',
      iconColor: 'text-emerald-600',
    },
    {
      key: 'active',
      label: 'Active Accounts',
      value: activeCount,
      sub: `${totalAccounts} total accounts`,
      percent: pct(activeCount, totalAccounts),
      icon: Users,
      accentFrom: '#8b5cf6',
      accentTo: '#7c3aed',
      iconBg: 'bg-violet-50',
      iconColor: 'text-violet-600',
    },
  ]

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      {defs.map(def => (
        <StatCard
          key={def.key}
          def={def}
          selected={selected === def.key}
          onClick={() => setSelected(prev => (prev === def.key ? null : def.key))}
        />
      ))}
    </div>
  )
}
