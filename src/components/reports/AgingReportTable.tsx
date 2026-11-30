'use client'

import { formatCurrency, REPORT_SCROLL_BOX, REPORT_STICKY_HEAD } from './reportFormat'

export interface AgingReportRow {
  associate_id?: number
  first_name?: string | null
  last_name?: string | null
  id: string | number
  added_on?: string | null
  start_date?: string | null
  end_date?: string | null
  program_term?: string | null
  event_title?: string | null
  client?: string | null
  property?: string | null
  sales_contact?: string | null
  sales_phone?: string | null
  sales_email?: string | null
  percent_fee?: string | number | null
  booking_status?: number
  program_revenue?: string | number | null
  placement_fee?: string | number | null
  placement_fee_received?: string | number | null
  placement_fee_outstanding?: string | number | null
  team_percentage?: string | number | null
}

export interface AgingReportGroup {
  name: string
  data: AgingReportRow[]
}

interface Props {
  groups: AgingReportGroup[]
  loading: boolean
}

const MONTH_MAP: Record<string, number> = {
  Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5,
  Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11,
}

function parseDMY(s: string | null | undefined): string {
  if (!s) return '—'
  const m = s.match(/^(\d{2})\/([A-Za-z]{3})\/(\d{2})$/)
  if (!m) return s
  const year = parseInt(m[3]) >= 50 ? 1900 + parseInt(m[3]) : 2000 + parseInt(m[3])
  const d = new Date(year, MONTH_MAP[m[2]] ?? 0, parseInt(m[1]))
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

function toNum(n: string | number | null | undefined): number {
  if (n === null || n === undefined || n === '') return 0
  return typeof n === 'string' ? parseFloat(n.replace(/,/g, '')) || 0 : n
}

function fmtPct(n: string | number | null | undefined): string {
  if (n === null || n === undefined || n === '') return '—'
  const num = toNum(n)
  return isNaN(num) ? '—' : `${num}%`
}

function str(v: string | number | null | undefined): string {
  return v != null && v !== '' ? String(v) : '—'
}

const COLS = [
  'Booking ID', 'Booking Date', 'Start Date', 'End Date', 'Terms',
  'Program Name', 'Client', 'Property', 'Sales Contact', 'Contact Phone #', 'Contact Email',
  'Placement Fee %', 'Program Revenue', 'Total Placement Fee', 'Gross Placement Fee Received', 'Outstanding Placement Fee',
]

function SkeletonRow() {
  return (
    <tr className="border-b border-slate-100">
      {COLS.map((_, i) => (
        <td key={i} className="px-3.5 py-3">
          <div className="h-3.5 bg-slate-100 animate-pulse rounded-full" style={{ width: `${40 + (i * 17) % 55}%` }} />
        </td>
      ))}
    </tr>
  )
}

export default function AgingReportTable({ groups, loading }: Props) {
  const totalRows = groups.reduce((s, g) => s + g.data.length, 0)
  let rowIndex = -1

  const grandTotal = groups.reduce(
    (s, g) => s + g.data.reduce((gs, r) => gs + toNum(r.placement_fee_outstanding), 0),
    0,
  )

  return (
    <div data-testid="aging-report-results" className="bg-white rounded-xl shadow-sm border border-slate-200/60 overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-100 bg-violet-50/50 flex items-center gap-2.5">
        <span className="text-[11px] font-bold uppercase tracking-widest text-violet-700">Aging Report Results</span>
        {!loading && (
          <span data-testid="aging-report-count" className="ml-auto text-[11px] text-slate-400">
            {totalRows} record{totalRows === 1 ? '' : 's'} · {groups.length} associate{groups.length === 1 ? '' : 's'}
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
          <tbody className="divide-y divide-slate-50">
            {loading ? (
              Array.from({ length: 6 }).map((_, i) => <SkeletonRow key={i} />)
            ) : groups.length === 0 ? (
              <tr>
                <td colSpan={COLS.length} className="px-5 py-10 text-center text-[13px] text-slate-400">
                  No records found for the selected criteria.
                </td>
              </tr>
            ) : (
              <>
                {groups.map((group) => {
                  const groupOutstanding = group.data.reduce(
                    (s, r) => s + toNum(r.placement_fee_outstanding), 0,
                  )
                  return (
                    <>
                      {/* Associate header */}
                      <tr key={`hdr-${group.name}`} className="bg-violet-50/70 border-b border-violet-100">
                        <td
                          colSpan={COLS.length}
                          className="px-3.5 py-2 text-[11px] font-bold uppercase tracking-wider text-violet-700"
                        >
                          {group.name}
                        </td>
                      </tr>

                      {/* Rows */}
                      {group.data.map((row, i) => {
                        rowIndex += 1
                        return (
                        <tr key={`${group.name}-${i}`} data-testid={`aging-report-row-${rowIndex}`} className="hover:bg-slate-50/60 transition-colors border-b border-slate-50">
                          <td className="px-3.5 py-3 font-medium text-slate-800 whitespace-nowrap">{str(row.id)}</td>
                          <td className="px-3.5 py-3 text-slate-600 whitespace-nowrap">{parseDMY(row.added_on)}</td>
                          <td className="px-3.5 py-3 text-slate-600 whitespace-nowrap">{parseDMY(row.start_date)}</td>
                          <td className="px-3.5 py-3 text-slate-600 whitespace-nowrap">{parseDMY(row.end_date)}</td>
                          <td className="px-3.5 py-3 text-slate-600">{str(row.program_term)}</td>
                          <td className="px-3.5 py-3 text-slate-600 max-w-[220px] truncate" title={row.event_title ?? ''}>{str(row.event_title)}</td>
                          <td className="px-3.5 py-3 text-slate-600 max-w-[160px] truncate" title={row.client ?? ''}>{str(row.client)}</td>
                          <td className="px-3.5 py-3 text-slate-600 max-w-[160px] truncate" title={row.property ?? ''}>{str(row.property)}</td>
                          <td className="px-3.5 py-3 text-slate-600 whitespace-nowrap">{str(row.sales_contact)}</td>
                          <td className="px-3.5 py-3 text-slate-600 whitespace-nowrap">{str(row.sales_phone)}</td>
                          <td className="px-3.5 py-3 text-slate-600">{str(row.sales_email)}</td>
                          <td className="px-3.5 py-3 text-slate-600 text-right whitespace-nowrap">{fmtPct(row.percent_fee)}</td>
                          <td className="px-3.5 py-3 text-slate-600 text-right whitespace-nowrap">{formatCurrency(row.program_revenue)}</td>
                          <td className="px-3.5 py-3 text-slate-600 text-right whitespace-nowrap">{formatCurrency(row.placement_fee)}</td>
                          <td className="px-3.5 py-3 text-slate-600 text-right whitespace-nowrap">{formatCurrency(row.placement_fee_received)}</td>
                          <td className="px-3.5 py-3 font-semibold text-slate-800 text-right whitespace-nowrap">{formatCurrency(row.placement_fee_outstanding)}</td>
                          
                        </tr>
                        )
                      })}

                      {/* Group subtotal */}
                      <tr key={`sub-${group.name}`} className="bg-slate-50 border-b border-slate-200">
                        <td colSpan={COLS.length - 4} />
                        <td className="px-3.5 py-2 text-right text-[11px] font-semibold text-slate-500 whitespace-nowrap" colSpan={3}>
                          Subtotal — Outstanding
                        </td>
                        <td className="px-3.5 py-2 text-right text-[13px] font-bold text-violet-700 whitespace-nowrap">
                          {formatCurrency(groupOutstanding)}
                        </td>
                        <td />
                      </tr>
                    </>
                  )
                })}

                {/* Grand total */}
                <tr className="bg-violet-100/60 border-t-2 border-violet-200">
                  <td colSpan={COLS.length - 4} />
                  <td className="px-3.5 py-3 text-right text-[12px] font-bold text-slate-600 whitespace-nowrap" colSpan={3}>
                    Grand Total — Outstanding
                  </td>
                  <td className="px-3.5 py-3 text-right text-[14px] font-extrabold text-violet-800 whitespace-nowrap">
                    {formatCurrency(grandTotal)}
                  </td>
                  <td />
                </tr>
              </>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
