'use client'

import { useEffect, useState } from 'react'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, LabelList, ResponsiveContainer,
} from 'recharts'
import clsx from 'clsx'
import { API_BASE, getToken } from '@/lib/auth'

const BLUE = '#3b82f6'
const EMERALD = '#10b981'
const ROSE = '#f43f5e'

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

type ChartRow = { label: string; scheduled: number; consumed: number; cancelled: number }

interface TooltipProps {
  active?: boolean
  payload?: Array<{ value: number; name: string; color: string }>
  label?: string
}

function CustomTooltip({ active, payload, label }: TooltipProps) {
  if (!active || !payload?.length) return null
  return (
    <div className="bg-white rounded-xl shadow-xl border border-slate-200 px-4 py-3 text-[13px] min-w-[160px]">
      <p className="font-semibold text-brand-navy mb-1.5">{label}</p>
      {payload.map((p) => (
        <div key={p.name} className="flex items-center justify-between gap-6">
          <span className="flex items-center gap-1.5 text-slate-500 capitalize">
            <span className="w-2 h-2 rounded-sm shrink-0" style={{ backgroundColor: p.color }} />
            {p.name}
          </span>
          <span className="font-bold text-slate-800">{p.value}</span>
        </div>
      ))}
    </div>
  )
}

function SkeletonChart() {
  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200/60 p-6 h-full">
      <div className="flex items-start justify-between mb-5">
        <div className="space-y-1.5">
          <div className="w-40 h-4 bg-slate-100 animate-pulse rounded-full" />
          <div className="w-28 h-3 bg-slate-100 animate-pulse rounded-full" />
        </div>
        <div className="w-32 h-8 bg-slate-100 animate-pulse rounded-lg" />
      </div>
      <div className="h-[220px] bg-slate-50 animate-pulse rounded-lg" />
    </div>
  )
}

export default function PlacementsChart() {
  const [period, setPeriod] = useState<Period>('1Y')
  const [chartData, setChartData] = useState<ChartRow[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    async function fetchData() {
      setLoading(true)
      try {
        const token = getToken()
        const headers: HeadersInit = token ? { Authorization: `Bearer ${token}` } : {}
        const res = await fetch(
          `${API_BASE}/api/dashboard/bookings-overview?period=${period}`,
          { headers }
        )
        if (!res.ok || cancelled) return
        const json = await res.json()
        const rows: ChartRow[] = (Array.isArray(json) ? json : (json.data ?? [])).map(
          (r: { label: string; scheduled?: number; consumed?: number; cancelled?: number }) => ({
            label:     r.label     ?? '',
            scheduled: r.scheduled ?? 0,
            consumed:  r.consumed  ?? 0,
            cancelled: r.cancelled ?? 0,
          })
        )
        if (!cancelled) setChartData(rows)
      } catch {
        // keep previous data on error
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    fetchData()
    return () => { cancelled = true }
  }, [period])

  if (loading && chartData.length === 0) return <SkeletonChart />

  const hasData = chartData.some(r => r.scheduled + r.consumed + r.cancelled > 0)

  function TotalLabel(props: { x?: string | number; y?: string | number; width?: string | number; index?: number }) {
    const { x, y, width, index } = props
    if (x === undefined || y === undefined || width === undefined || index === undefined) return null
    const row = chartData[index]
    const total = row ? row.scheduled + row.consumed + row.cancelled : 0
    if (total === 0) return null
    return (
      <text x={Number(x) + Number(width) / 2} y={Number(y) - 6} textAnchor="middle" fontSize={11} fontWeight={600} fill="#475569">
        {total}
      </text>
    )
  }

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200/60 p-6 h-full
      hover:shadow-md hover:border-slate-300/70 transition-all duration-200">

      <div className="flex items-start justify-between mb-5">
        <div>
          <h3 className="text-[15px] font-semibold text-brand-navy">Bookings Overview</h3>
          <p className="text-[12px] text-slate-400 mt-0.5">{subtitles[period]}</p>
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
        <>
          <div className="flex items-center gap-4 mb-3">
            {[
              { name: 'Scheduled', color: BLUE },
              { name: 'Consumed', color: EMERALD },
              { name: 'Cancelled', color: ROSE },
            ].map((entry) => (
              <span key={entry.name} className="flex items-center gap-1.5 text-[12px] text-slate-600">
                <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: entry.color }} />
                {entry.name}
              </span>
            ))}
          </div>

          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={chartData} margin={{ top: 16, right: 4, left: -20, bottom: 0 }}>
              <CartesianGrid stroke="#f1f5f9" strokeDasharray="3 0" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
              <Tooltip content={<CustomTooltip />} cursor={{ fill: '#f8fafc' }} />
              <Bar dataKey="scheduled" name="scheduled" stackId="bookings" fill={BLUE} barSize={26} />
              <Bar dataKey="consumed" name="consumed" stackId="bookings" fill={EMERALD} barSize={26} />
              <Bar dataKey="cancelled" name="cancelled" stackId="bookings" fill={ROSE} barSize={26} radius={[3, 3, 0, 0]}>
                <LabelList dataKey="cancelled" content={TotalLabel} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </>
      ) : (
        <div className="h-[220px] flex items-center justify-center text-[13px] text-slate-400">
          No booking data available
        </div>
      )}
    </div>
  )
}
