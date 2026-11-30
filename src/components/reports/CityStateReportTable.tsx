'use client'

import { arStatusStyle, formatCurrency, REPORT_SCROLL_BOX, REPORT_STICKY_HEAD } from './reportFormat'

export interface CityReportRow {
  id?: string | number
  added_on?: string
  property?: string
  client?: string
  start_date?: string
  end_date?: string
  original_quantity?: string | number
  current_quantity?: string | number
  original_revenue?: string | number
  current_revenue?: string | number
  percent_fee?: string | number
  program_fee?: string | number
  fee_received?: string | number
  fee_received_date?: string
  team_percentage?: string | number
  leadership_fee?: string | number
  balance_due?: string | number
  ar_status?: string
  booking_status?: number
}

export interface CityGroup {
  name: string
  total_original_revenue?: number | string
  total_current_revenue?: number | string
  grand_original_revenue?: number | string
  grand_current_revenue?: number | string
  data: CityReportRow[]
}

// Legacy flat-row interface kept for backward compat
export interface CityStateReportRow {
  booking_id?: string | number | null
  booking_date?: string | null
  property?: string | null
  client?: string | null
  start_date?: string | null
  end_date?: string | null
  original_quantity?: number | string | null
  original_revenue?: number | string | null
  placement_fee_pct?: number | string | null
  total_fee?: number | string | null
  current_quantity?: number | string | null
  current_revenue?: number | string | null
  total_fee_received?: number | string | null
  fee_received_date?: string | null
  ar_status?: string | null
}

interface Props {
  cityGroups?: CityGroup[]
  rows?: CityStateReportRow[]
  loading: boolean
  reportType: 'city' | 'state'
}

function fmtPct(n?: number | string | null) {
  if (n === null || n === undefined || n === '') return '—'
  return `${n}%`
}

function str(v?: string | number | null) {
  if (v === null || v === undefined || v === '' || v === 'N/A') return '—'
  return String(v)
}

const COLS = [
  { label: 'Booking ID',    align: 'left'  },
  { label: 'Booking Date',      align: 'left'  },
  { label: 'Property',      align: 'left'  },
  { label: 'Client',        align: 'left'  },
  { label: 'Start Date',    align: 'left'  },
  { label: 'End Date',      align: 'left'  },
  { label: 'Orig. Qty',     align: 'right' },

  { label: 'Orig. Revenue', align: 'right' },
 
  { label: 'Placement Fee %',         align: 'right' },
  { label: 'Total Fee',   align: 'right' },
    { label: 'Curr. Qty',     align: 'right' },
   { label: 'Curr. Revenue', align: 'right' },
  { label: 'Total Fee Received',  align: 'right' },
  { label: 'Fee Rec. Date', align: 'left'  },
  
  { label: 'AR Status',     align: 'left'  },
]

const COL_COUNT = COLS.length

function SkeletonRow() {
  return (
    <tr className="border-b border-slate-100">
      {COLS.map((_, i) => (
        <td key={i} className="px-3.5 py-3">
          <div className="h-3.5 bg-slate-100 animate-pulse rounded-full" style={{ width: `${50 + (i * 13) % 50}%` }} />
        </td>
      ))}
    </tr>
  )
}

function GroupHeader({ group, label, testId }: { group: CityGroup; label: string; testId: string }) {
  const grandOrig = group.grand_original_revenue ?? group.total_original_revenue
  const grandCurr = group.grand_current_revenue ?? group.total_current_revenue
  return (
    <tr data-testid={testId} className="border-y border-blue-200 bg-blue-600">
      <td colSpan={2} className="px-4 py-2.5">
        <span className="text-[12px] font-bold text-white uppercase tracking-wide">
          {label}: {group.name}
        </span>
      </td>
      <td colSpan={5} className="px-3.5 py-2.5" />
      <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
        <span className="text-[10.5px] text-blue-200">Orig: </span>
        <span className="text-[12px] font-bold text-white">{formatCurrency(grandOrig)}</span>
      </td>
      <td colSpan={4} className="px-3.5 py-2.5 text-right whitespace-nowrap">
        <span className="text-[10.5px] text-blue-200">Curr: </span>
        <span className="text-[12px] font-bold text-white">{formatCurrency(grandCurr)}</span>
      </td>
      <td colSpan={COL_COUNT - 10} className="px-3.5 py-2.5" />
    </tr>
  )
}

function DataRow({ item, index }: { item: CityReportRow; index: number }) {
  return (
    <tr data-testid={`city-state-report-row-${index}`} className="hover:bg-slate-50/60 transition-colors border-b border-slate-100 last:border-0">
      <td className="px-3.5 py-2.5 font-medium text-slate-800 whitespace-nowrap">{str(item.id)}</td>
      <td className="px-3.5 py-2.5 text-slate-600 whitespace-nowrap">{str(item.added_on)}</td>
      <td className="px-3.5 py-2.5 text-slate-600 max-w-[220px]">{str(item.property)}</td>
      <td className="px-3.5 py-2.5 text-slate-600 max-w-[180px]">{str(item.client)}</td>
      <td className="px-3.5 py-2.5 text-slate-600 whitespace-nowrap">{str(item.start_date)}</td>
      <td className="px-3.5 py-2.5 text-slate-600 whitespace-nowrap">{str(item.end_date)}</td>
      <td className="px-3.5 py-2.5 text-slate-600 text-right whitespace-nowrap">{str(item.original_quantity)}</td>

      <td className="px-3.5 py-2.5 text-slate-600 text-right whitespace-nowrap">{formatCurrency(item.original_revenue)}</td>

      <td className="px-3.5 py-2.5 text-slate-600 text-right whitespace-nowrap">{fmtPct(item.percent_fee)}</td>
      <td className="px-3.5 py-2.5 text-slate-600 text-right whitespace-nowrap">{formatCurrency(item.program_fee)}</td>
            <td className="px-3.5 py-2.5 text-slate-600 text-right whitespace-nowrap">{str(item.current_quantity)}</td>
      <td className="px-3.5 py-2.5 text-slate-600 text-right whitespace-nowrap">{formatCurrency(item.current_revenue)}</td>
      <td className="px-3.5 py-2.5 text-slate-600 text-right whitespace-nowrap">{formatCurrency(item.fee_received)}</td>
      <td className="px-3.5 py-2.5 text-slate-600 whitespace-nowrap">{str(item.fee_received_date)}</td>

      <td className="px-3.5 py-2.5 whitespace-nowrap">
        {item.ar_status ? (
          <span className={`text-[11px] font-semibold px-2.5 py-1 rounded-full capitalize ${arStatusStyle(item.ar_status)}`}>
            {item.ar_status}
          </span>
        ) : '—'}
      </td>
    </tr>
  )
}

function countGroupRows(groups: CityGroup[]) {
  return groups.reduce((n, g) => n + (g.data?.length ?? 0), 0)
}

export default function CityStateReportTable({ cityGroups, rows: flatRows, loading, reportType }: Props) {
  const groupLabel = reportType === 'city' ? 'City' : 'State'
  const safeGroups = Array.isArray(cityGroups) && cityGroups.length > 0 ? cityGroups : null
  const safeRows   = Array.isArray(flatRows) ? flatRows : []

  const totalBookings = safeGroups ? countGroupRows(safeGroups) : safeRows.length
  const groupCount    = safeGroups?.length ?? 0
  let rowIndex = -1

  return (
    <div data-testid="city-state-report-results" className="bg-white rounded-xl shadow-sm border border-slate-200/60 overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-100 bg-blue-50/50 flex items-center gap-2.5">
        <span className="text-[11px] font-bold uppercase tracking-widest text-blue-700">
          {groupLabel} Report Results
        </span>
        {!loading && (
          <span data-testid="city-state-report-count" className="ml-auto text-[11px] text-slate-400">
            {safeGroups
              ? `${groupCount} ${groupLabel.toLowerCase()}${groupCount === 1 ? '' : 's'} · ${totalBookings} booking${totalBookings === 1 ? '' : 's'}`
              : `${totalBookings} record${totalBookings === 1 ? '' : 's'}`
            }
          </span>
        )}
      </div>

      <div className={REPORT_SCROLL_BOX}>
        <table className="w-full text-[12.5px]" style={{ minWidth: '1800px' }}>
          <thead className={REPORT_STICKY_HEAD}>
            <tr>
              {COLS.map(col => (
                <th
                  key={col.label}
                  className={`px-3.5 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap ${col.align === 'right' ? 'text-right' : 'text-left'}`}
                >
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              Array.from({ length: 6 }).map((_, i) => <SkeletonRow key={i} />)
            ) : safeGroups ? (
              safeGroups.length === 0 ? (
                <tr>
                  <td colSpan={COL_COUNT} className="px-5 py-10 text-center text-[13px] text-slate-400">
                    No records found for the selected criteria.
                  </td>
                </tr>
              ) : (
                safeGroups.map((group, gi) => (
                  <>
                    <GroupHeader key={`gh-${gi}`} group={group} label={groupLabel} testId={`city-state-report-group-${gi}`} />
                    {group.data?.map((item, ii) => {
                      rowIndex += 1
                      return <DataRow key={`dr-${gi}-${ii}`} item={item} index={rowIndex} />
                    })}
                  </>
                ))
              )
            ) : safeRows.length === 0 ? (
              <tr>
                <td colSpan={COL_COUNT} className="px-5 py-10 text-center text-[13px] text-slate-400">
                  No records found for the selected criteria.
                </td>
              </tr>
            ) : (
              safeRows.map((row, i) => (
                <DataRow
                  key={i}
                  index={i}
                  item={{
                    id: row.booking_id ?? undefined,
                    added_on: row.booking_date ?? undefined,
                    property: row.property ?? undefined,
                    client: row.client ?? undefined,
                    start_date: row.start_date ?? undefined,
                    end_date: row.end_date ?? undefined,
                    original_quantity: row.original_quantity ?? undefined,
                    current_quantity: row.current_quantity ?? undefined,
                    original_revenue: row.original_revenue ?? undefined,
                    current_revenue: row.current_revenue ?? undefined,
                    percent_fee: row.placement_fee_pct ?? undefined,
                    program_fee: row.total_fee ?? undefined,
                    fee_received: row.total_fee_received ?? undefined,
                    fee_received_date: row.fee_received_date ?? undefined,
                    ar_status: row.ar_status ?? undefined,
                  }}
                />
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
