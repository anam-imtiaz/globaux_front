'use client'

import { useEffect, useState } from 'react'
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer,
} from 'recharts'
import clsx from 'clsx'
import { API_BASE, getToken } from '@/lib/auth'

const NAVY = '#1d3572'
const BLUE = '#3b82f6'

type Period = '7D' | '30D' | '90D' | '1Y'

const PERIODS: { id: Period; label: string }[] = [
  { id: '7D',  label: '7D'  },
  { id: '30D', label: '30D' },
  { id: '90D', label: '90D' },
  { id: '1Y',  label: '1Y'  },
]

const subtitles: Record<Period, string> = {
  '7D':  'Last 7 days · Daily',
  '30D': 'Last 30 days · Weekly',
  '90D': 'Last quarter · Monthly',
  '1Y':  'Full year · Monthly',
}

type ChartRow = { label: string; amount: number }

function fmtAmount(v: number): string {
  if (v >= 1_000_000) return `$${(v / 1_000_000).toFixed(2)}M`
  if (v >= 1_000)     return `$${(v / 1_000).toFixed(2)}K`
  return `$${v.toLocaleString()}`
}

interface TooltipProps {
  active?: boolean
  payload?: Array<{ value: number }>
  label?: string
}

function CustomTooltip({ active, payload, label }: TooltipProps) {
  if (!active || !payload?.length) return null
  return (
    <div className="bg-white rounded-xl shadow-xl border border-slate-200 px-4 py-3 text-[13px] min-w-[140px]">
      <p className="font-semibold text-brand-navy mb-1.5">{label}</p>
      <div className="flex items-center justify-between gap-6">
        <span className="flex items-center gap-1.5 text-slate-500">
          <span className="w-2 h-2 rounded-sm shrink-0" style={{ backgroundColor: BLUE }} />
          Revenue
        </span>
        <span className="font-bold text-slate-800">
          ${payload[0].value.toLocaleString()}
        </span>
      </div>
    </div>
  )
}

function SkeletonChart() {
  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200/60 p-6">
      <div className="flex items-start justify-between mb-5">
        <div className="space-y-1.5">
          <div className="w-36 h-4 bg-slate-100 animate-pulse rounded-full" />
          <div className="w-28 h-3 bg-slate-100 animate-pulse rounded-full" />
        </div>
        <div className="w-32 h-8 bg-slate-100 animate-pulse rounded-lg" />
      </div>
      <div className="h-[260px] bg-slate-50 animate-pulse rounded-lg" />
    </div>
  )
}

export default function RevenueChart({ refreshKey }: { refreshKey?: number } = {}) {
  const [period, setPeriod] = useState<Period>('1Y')
  const [chartData, setChartData] = useState<ChartRow[]>([])
  const [loading, setLoading] = useState(true)
  const [total, setTotal] = useState(0)

  useEffect(() => {
    let cancelled = false
    async function fetchData() {
      setLoading(true)
      try {
        const token = getToken()
        const headers: HeadersInit = token ? { Authorization: `Bearer ${token}` } : {}
        const res = await fetch(
          `${API_BASE}/api/dashboard/revenue-overview?period=${period}`,
          { headers }
        )
        if (!res.ok || cancelled) return
        const json = await res.json()
        const rows: ChartRow[] = (Array.isArray(json) ? json : (json.data ?? [])).map(
          (r: { label: string; amount?: number }) => ({
            label:  r.label  ?? '',
            amount: r.amount ?? 0,
          })
        )
        if (!cancelled) {
          setChartData(rows)
          setTotal(rows.reduce((s, r) => s + r.amount, 0))
        }
      } catch {
        // leave previous data on error
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    fetchData()
    return () => { cancelled = true }
  }, [period, refreshKey])

  if (loading) return <SkeletonChart />

  const hasData = chartData.some(r => r.amount > 0)

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200/60 p-6
      hover:shadow-md hover:border-slate-300/70 transition-all duration-200">

      <div className="flex items-start justify-between mb-5">
        <div>
          <h3 className="text-[15px] font-semibold text-brand-navy">Revenue Overview</h3>
          <p className="text-[12px] text-slate-400 mt-0.5">{subtitles[period]}</p>
          {hasData && (
            <p className="text-[22px] font-bold text-brand-navy mt-2 tabular-nums tracking-tight">
              {fmtAmount(total)}
              <span className="text-[13px] font-normal text-slate-400 ml-1.5">total</span>
            </p>
          )}
        </div>

        <div className="flex gap-1 p-1 bg-slate-100 rounded-lg">
          {PERIODS.map((p) => (
            <button
              key={p.id}
              onClick={() => setPeriod(p.id)}
              className={clsx(
                'px-3 py-1 text-[12px] font-medium rounded-md transition-all duration-150',
                'active:scale-[0.94]',
                period === p.id
                  ? 'bg-white text-brand-navy shadow-sm'
                  : 'text-slate-500 hover:text-brand-navy hover:bg-white/60'
              )}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {hasData ? (
        <ResponsiveContainer width="100%" height={260}>
          <AreaChart
            data={chartData}
            margin={{ top: 8, right: 4, left: 0, bottom: 0 }}
          >
            <defs>
              <linearGradient id="revenueGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%"  stopColor={BLUE} stopOpacity={0.18} />
                <stop offset="95%" stopColor={BLUE} stopOpacity={0.01} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="#f1f5f9" strokeDasharray="3 0" vertical={false} />
            <XAxis
              dataKey="label"
              tick={{ fontSize: 11, fill: '#94a3b8' }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              tick={{ fontSize: 11, fill: '#94a3b8' }}
              axisLine={false}
              tickLine={false}
              width={44}
              tickFormatter={fmtAmount}
              domain={[0, 'auto']}
            />
            <Tooltip
              content={<CustomTooltip />}
              cursor={{ stroke: NAVY, strokeWidth: 1, strokeDasharray: '4 2' }}
            />
            <Area
              type="monotone"
              dataKey="amount"
              stroke={BLUE}
              strokeWidth={2}
              fill="url(#revenueGrad)"
              dot={false}
              activeDot={{ r: 4, fill: BLUE, stroke: '#fff', strokeWidth: 2 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      ) : (
        <div className="h-[260px] flex items-center justify-center text-[13px] text-slate-400">
          No revenue data available
        </div>
      )}
    </div>
  )
}
