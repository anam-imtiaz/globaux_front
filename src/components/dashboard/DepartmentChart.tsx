'use client'

import { useEffect, useMemo, useState } from 'react'
import { Building2, ArrowUpRight, ArrowDownRight } from 'lucide-react'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Cell, ResponsiveContainer } from 'recharts'
import clsx from 'clsx'
import { API_BASE, getToken } from '@/lib/auth'
import type { ApiBooking } from '@/components/booking/BookingTypes'

type Trend = 'up' | 'down' | 'flat'

// GET /api/dashboard/top-companies →
// { data: { month: "2026-09", previous_month: "2026-08", companies: ApiTopCompany[] } }
// `count` / `previous_count` are bookings in `month` / `previous_month`; `count` is
// what the bars show and both drive the trend arrow. `total_count` (all-time) is unused.
interface ApiTopCompany {
  company_id: number
  name: string | null
  count: number | string
  previous_count?: number | string
  total_count?: number | string
  trend?: string | null
}

interface TopCompanyRow {
  name: string
  count: number
  trend: Trend
}

function normalizeTopCompany(r: ApiTopCompany): TopCompanyRow {
  const monthCount = Number(r.count ?? 0) || 0
  const t = String(r.trend ?? '').toLowerCase()
  let trend: Trend
  if (t === 'up' || t === 'down' || t === 'flat') trend = t
  else {
    const prev = Number(r.previous_count ?? 0) || 0
    trend = monthCount > prev ? 'up' : monthCount < prev ? 'down' : 'flat'
  }
  return { name: r.name || 'Unknown', count: monthCount, trend }
}

// "2026-09" → "September 2026"; anything unparseable is shown as-is.
function formatMonth(ym: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(ym)
  if (!m) return ym
  return new Date(Number(m[1]), Number(m[2]) - 1, 1)
    .toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
}

// Shade the ranked rows from dark (top company) to light, rather than giving
// each company its own hue — the bar length already encodes rank/share.
const PALETTE = ['#1e2a5e', '#2c3e8c', '#3d5ec9', '#4f74e0', '#6b8ee8', '#a8c0f0']

interface CompanyGroup {
  name: string
  count: number
  color: string
}

function monthKey(d: Date) {
  return `${d.getFullYear()}-${d.getMonth()}`
}

// Greedily wraps a company name onto up to 2 short lines for the chart's axis
// label — SVG <text> doesn't wrap on its own.
function wrapLabel(name: string, maxCharsPerLine = 9): [string, string?] {
  if (name.length <= maxCharsPerLine) return [name]
  const words = name.split(' ')
  let line1 = ''
  let i = 0
  for (; i < words.length; i++) {
    const next = line1 ? `${line1} ${words[i]}` : words[i]
    if (next.length > maxCharsPerLine && line1) break
    line1 = next
  }
  const rest = words.slice(i).join(' ')
  if (!rest) return [line1]
  const line2 = rest.length > maxCharsPerLine ? `${rest.slice(0, maxCharsPerLine - 1)}…` : rest
  return [line1, line2]
}

function CompanyAxisTick({ x, y, payload }: { x?: number; y?: number; payload?: { value: string } }) {
  if (x === undefined || y === undefined || !payload) return null
  const [line1, line2] = wrapLabel(payload.value)
  return (
    <text x={x} y={y} textAnchor="end" fill="#475569" fontSize={11}>
      <tspan x={x} dy={line2 ? -2 : 4}>{line1}</tspan>
      {line2 && <tspan x={x} dy={13}>{line2}</tspan>}
    </text>
  )
}

function SkeletonChart() {
  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200/60 p-6">
      <div className="space-y-1.5 mb-5">
        <div className="w-32 h-4 bg-slate-100 animate-pulse rounded-full" />
        <div className="w-40 h-3 bg-slate-100 animate-pulse rounded-full" />
      </div>
      <div className="space-y-3">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="h-6 bg-slate-50 animate-pulse rounded-lg" />
        ))}
      </div>
    </div>
  )
}

interface Props {
  bookings: ApiBooking[]
  loading: boolean
  refreshKey?: number
}

export default function DepartmentChart({ bookings, loading, refreshKey }: Props) {
  const [selected, setSelected] = useState<string | null>(null)
  // null = /api/dashboard/top-companies unavailable → derive from `bookings` instead.
  const [apiRows, setApiRows] = useState<TopCompanyRow[] | null>(null)
  const [apiLoading, setApiLoading] = useState(true)
  const [apiMonth, setApiMonth] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    async function fetchData() {
      setApiLoading(true)
      try {
        const token = getToken()
        const headers: HeadersInit = token ? { Authorization: `Bearer ${token}` } : {}
        const res = await fetch(`${API_BASE}/api/dashboard/top-companies`, { headers })
        if (!res.ok) { if (!cancelled) setApiRows(null); return }
        const json = await res.json()
        const payload = json?.data ?? json
        const raw: unknown = payload?.companies
        if (!Array.isArray(raw)) { if (!cancelled) setApiRows(null); return }
        if (!cancelled) {
          setApiRows((raw as ApiTopCompany[]).map(normalizeTopCompany))
          setApiMonth(typeof payload.month === 'string' ? payload.month : null)
        }
      } catch {
        if (!cancelled) setApiRows(null)
      } finally {
        if (!cancelled) setApiLoading(false)
      }
    }
    fetchData()
    return () => { cancelled = true }
  }, [refreshKey])

  // Current-month bookings per company, matching the API's `count`.
  const localGroups = useMemo<CompanyGroup[]>(() => {
    const thisKey = monthKey(new Date())
    const counts = new Map<string, number>()
    bookings.forEach((b) => {
      if (!b.start_date) return
      const d = new Date(b.start_date)
      if (Number.isNaN(d.getTime()) || monthKey(d) !== thisKey) return
      const name = b.company_name ?? b.company ?? 'Unknown'
      counts.set(name, (counts.get(name) ?? 0) + 1)
    })
    return Array.from(counts.entries())
      .map(([name, count], i) => ({
        name,
        count,
        color: PALETTE[i % PALETTE.length],
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6)
  }, [bookings])

  // Per-company this-month-vs-last-month direction, shown as a small trend
  // indicator next to each row (up / down / flat when there's nothing to compare).
  const localTrend = useMemo(() => {
    const now = new Date()
    const thisKey = monthKey(now)
    const lastKey = monthKey(new Date(now.getFullYear(), now.getMonth() - 1, 1))
    const thisMonth = new Map<string, number>()
    const lastMonth = new Map<string, number>()
    bookings.forEach((b) => {
      if (!b.start_date) return
      const d = new Date(b.start_date)
      if (Number.isNaN(d.getTime())) return
      const name = b.company_name ?? b.company ?? 'Unknown'
      const key = monthKey(d)
      if (key === thisKey) thisMonth.set(name, (thisMonth.get(name) ?? 0) + 1)
      else if (key === lastKey) lastMonth.set(name, (lastMonth.get(name) ?? 0) + 1)
    })
    const result = new Map<string, 'up' | 'down' | 'flat'>()
    for (const name of new Set([...thisMonth.keys(), ...lastMonth.keys()])) {
      const t = thisMonth.get(name) ?? 0
      const l = lastMonth.get(name) ?? 0
      result.set(name, t > l ? 'up' : t < l ? 'down' : 'flat')
    }
    return result
  }, [bookings])

  const groups = useMemo<CompanyGroup[]>(() => {
    if (!apiRows) return localGroups
    return apiRows
      .slice()
      .sort((a, b) => b.count - a.count)
      .slice(0, 6)
      .map((r, i) => ({ name: r.name, count: r.count, color: PALETTE[i % PALETTE.length] }))
  }, [apiRows, localGroups])

  const companyTrend = useMemo<Map<string, Trend>>(
    () => (apiRows ? new Map(apiRows.map((r) => [r.name, r.trend])) : localTrend),
    [apiRows, localTrend],
  )

  if (apiLoading || (apiRows === null && loading)) return <SkeletonChart />

  const toggle = (name: string) => setSelected((prev) => (prev === name ? null : name))
  const hasData = groups.length > 0

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200/60 p-6
      hover:shadow-md hover:border-slate-300/70 transition-all duration-200">

      <div className="mb-5">
        <h3 className="text-[15px] font-semibold text-brand-navy">Top Companies</h3>
        <p className="text-[12px] text-slate-400 mt-0.5">
          {selected
            ? `Focusing: ${selected}`
            : apiRows
              ? `Bookings in ${apiMonth ? formatMonth(apiMonth) : 'this month'} by company · trend vs last month`
              : 'Bookings this month by company · trend vs last month'}
        </p>
      </div>

      {hasData ? (
        <>
          <ResponsiveContainer width="100%" height={groups.length * 32 + 20}>
            <BarChart data={groups} layout="vertical" margin={{ top: 0, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid horizontal={false} stroke="#f1f5f9" />
              <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
              <YAxis type="category" dataKey="name" width={86} tick={<CompanyAxisTick />} axisLine={false} tickLine={false} />
              <Bar dataKey="count" barSize={18} radius={[0, 4, 4, 0]}>
                {groups.map((g) => (
                  <Cell
                    key={g.name}
                    fill={g.color}
                    cursor="pointer"
                    opacity={selected !== null && selected !== g.name ? 0.35 : 1}
                    onClick={() => toggle(g.name)}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>

          <div className="mt-4 pt-4 border-t border-slate-100 space-y-2.5">
            {groups.map((g) => {
              const isSelected = selected === g.name
              const isDimmed = selected !== null && !isSelected
              const dir = companyTrend.get(g.name) ?? 'flat'

              return (
                <div
                  key={g.name}
                  onClick={() => toggle(g.name)}
                  className={clsx(
                    'flex items-center gap-2.5 cursor-pointer rounded-lg px-2 py-1 -mx-2',
                    'transition-all duration-200',
                    isSelected ? 'bg-brand-navy/[0.06]' : 'hover:bg-brand-navy/[0.04]',
                    isDimmed && 'opacity-40'
                  )}
                >
                  <span className="w-2 h-2 rounded-sm shrink-0" style={{ backgroundColor: g.color }} />
                  <span className="text-[13px] text-slate-700 flex-1 min-w-0 truncate">{g.name}</span>
                  {dir === 'up' && <ArrowUpRight size={12} aria-label="trend up" className="text-emerald-500 shrink-0" />}
                  {dir === 'down' && <ArrowDownRight size={12} aria-label="trend down" className="text-red-500 shrink-0" />}
                  {dir === 'flat' && <span aria-label="trend flat" className="text-slate-300 text-[13px] leading-none shrink-0">—</span>}
                  <span className="text-[13px] font-bold text-slate-800 min-w-[1.25rem] text-right shrink-0 tabular-nums">{g.count.toLocaleString()}</span>
                </div>
              )
            })}
          </div>
        </>
      ) : (
        <div className="py-10 text-center">
          <Building2 size={28} className="text-slate-200 mx-auto mb-2" />
          <p className="text-[13px] text-slate-400">No booking data</p>
        </div>
      )}

      {selected && (
        <button
          onClick={() => setSelected(null)}
          className="mt-4 w-full py-2 rounded-lg text-[12px] font-medium
            text-brand-navy/50 hover:text-brand-navy hover:bg-brand-navy/[0.05]
            active:scale-[0.98] transition-all duration-150"
        >
          ✕ Clear selection
        </button>
      )}
    </div>
  )
}
