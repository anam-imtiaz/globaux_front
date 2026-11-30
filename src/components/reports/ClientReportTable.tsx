'use client'

import { Fragment } from 'react'
import { arStatusStyle, formatCurrency, REPORT_SCROLL_BOX, REPORT_STICKY_HEAD } from './reportFormat'

export interface ClientReportRow {
  booking_id: string | number
  booking_date: string
  property: string
  client: string
  start_date: string
  end_date: string
  original_quantity: number | string
  original_revenue: number | string
  placement_fee_pct: number | string
  total_fee: number | string
  current_quantity: number | string
  current_revenue: number | string
  fee_received: number | string
  fee_received_date: string
  associate_fee: number | string
  associate_fee_received: number | string
  leadership_fee: number | string
  team_percentage: number | string
  balance_due: number | string
  ar_status: string
}

export interface ClientReportGroup {
  name: string
  data: ClientReportRow[]
  total_original_revenue: string
  total_current_revenue: string
}

interface Props {
  groups: ClientReportGroup[]
  loading: boolean
}

function fmtDate(d?: string | null) {
  if (!d || d === 'N/A') return '—'
  const parsed = new Date(d)
  if (isNaN(parsed.getTime())) return d
  return parsed.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
}

function fmtPct(n?: number | string | null) {
  if (n === null || n === undefined || n === '') return '—'
  const num = typeof n === 'string' ? parseFloat(n) : n
  if (isNaN(num)) return '—'
  return `${num}%`
}

function fmtQty(n?: number | string | null) {
  if (n === null || n === undefined || n === '') return '—'
  return String(n)
}

const COLS = [
  'Booking ID', 'Booking Date', 'Property',
  'Start Date', 'End Date',
  'Orig Qty', 'Orig Revenue', 'Placement Fee  %', 'Total Fee',
  'Curr Qty', 'Curr Revenue',
  'Total Fee Received', 'Fee Recv. Date',
   'AR Status',
]

function SkeletonRow() {
  return (
    <tr className="border-b border-slate-100 last:border-0">
      {COLS.map((_, i) => (
        <td key={i} className="px-3.5 py-3">
          <div className="h-3.5 bg-slate-100 animate-pulse rounded-full" style={{ width: `${50 + (i * 13) % 50}%` }} />
        </td>
      ))}
    </tr>
  )
}

export default function ClientReportTable({ groups, loading }: Props) {
  const totalRows = groups.reduce((sum, g) => sum + g.data.length, 0)
  let rowIndex = -1

  return (
    <div data-testid="client-report-results" className="bg-white rounded-xl shadow-sm border border-slate-200/60 overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-100 bg-blue-50/50 flex items-center gap-2.5">
        <span className="text-[11px] font-bold uppercase tracking-widest text-blue-700">Client Report Results</span>
        {!loading && (
          <span data-testid="client-report-count" className="ml-auto text-[11px] text-slate-400">
            {groups.length} client{groups.length === 1 ? '' : 's'} · {totalRows} booking{totalRows === 1 ? '' : 's'}
          </span>
        )}
      </div>

      <div className={REPORT_SCROLL_BOX}>
        <table className="w-full text-[12.5px]">
          <thead className={REPORT_STICKY_HEAD}>
            <tr>
              {COLS.map(col => (
                <th
                  key={col}
                  className="px-3.5 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap"
                >
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              Array.from({ length: 6 }).map((_, i) => <SkeletonRow key={i} />)
            ) : groups.length === 0 ? (
              <tr>
                <td colSpan={COLS.length} className="px-5 py-10 text-center text-[13px] text-slate-400">
                  No records found for the selected criteria.
                </td>
              </tr>
            ) : (
              groups.map((group, gi) => (
                <Fragment key={`group-${gi}`}>
                  {/* Client group header */}
                  <tr key={`header-${gi}`} data-testid={`client-report-group-${gi}`} className="bg-blue-50/70 border-t border-blue-100">
                    <td
                      colSpan={COLS.length}
                      className="px-4 py-2 text-[12px] font-bold text-blue-800"
                    >
                      {group.name}
                    </td>
                  </tr>

                  {/* Booking rows */}
                  {group.data.map((row, ri) => {
                    rowIndex += 1
                    return (
                    <tr key={`${gi}-${ri}`} data-testid={`client-report-row-${rowIndex}`} className="border-b border-slate-50 hover:bg-slate-50/60 transition-colors">
                      <td className="px-3.5 py-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">#{row.booking_id}</td>
                      <td className="px-3.5 py-3 text-slate-600 whitespace-nowrap">{fmtDate(row.booking_date)}</td>
                      <td className="px-3.5 py-3 text-slate-700 font-medium max-w-[180px] truncate">{row.property || '—'}</td>
                      <td className="px-3.5 py-3 text-slate-600 whitespace-nowrap">{fmtDate(row.start_date)}</td>
                      <td className="px-3.5 py-3 text-slate-600 whitespace-nowrap">{fmtDate(row.end_date)}</td>
                      <td className="px-3.5 py-3 text-slate-600 text-right">{fmtQty(row.original_quantity)}</td>
                      <td className="px-3.5 py-3 text-slate-700 text-right whitespace-nowrap">{formatCurrency(row.original_revenue)}</td>
                      <td className="px-3.5 py-3 text-slate-600 text-right whitespace-nowrap">{fmtPct(row.placement_fee_pct)}</td>
                      <td className="px-3.5 py-3 text-slate-700 text-right whitespace-nowrap">{formatCurrency(row.total_fee)}</td>
                      <td className="px-3.5 py-3 text-slate-600 text-right">{fmtQty(row.current_quantity)}</td>
                      <td className="px-3.5 py-3 text-slate-700 text-right whitespace-nowrap">{formatCurrency(row.current_revenue)}</td>
                      <td className="px-3.5 py-3 text-slate-600 text-right whitespace-nowrap">{formatCurrency(row.fee_received)}</td>
                      <td className="px-3.5 py-3 text-slate-600 whitespace-nowrap">
                        {row.fee_received_date && row.fee_received_date !== 'N/A' ? fmtDate(row.fee_received_date) : '—'}
                      </td>
                      <td className="px-3.5 py-3 whitespace-nowrap">
                        {row.ar_status ? (
                          <span className={`text-[11px] font-semibold px-2.5 py-1 rounded-full ${arStatusStyle(row.ar_status)}`}>
                            {row.ar_status}
                          </span>
                        ) : '—'}
                      </td>
                    </tr>
                    )
                  })}

                  {/* Subtotal row */}
                  <tr key={`subtotal-${gi}`} data-testid={`client-report-subtotal-${gi}`} className="bg-slate-50 border-t border-slate-200">
                    <td colSpan={6} className="px-4 py-2 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                      Subtotal — {group.name}
                    </td>
                    <td className="px-3.5 py-2 text-right text-[12px] font-bold text-slate-800 whitespace-nowrap">
                      {formatCurrency(group.total_original_revenue)}
                    </td>
                    <td colSpan={3} />
                    <td className="px-3.5 py-2 text-right text-[12px] font-bold text-slate-800 whitespace-nowrap">
                      {formatCurrency(group.total_current_revenue)}
                    </td>
                    <td colSpan={COLS.length - 11} />
                  </tr>
                </Fragment>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
