'use client'

import { useState } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { formatCurrency, REPORT_SCROLL_BOX, REPORT_STICKY_HEAD } from './reportFormat'

export interface AdvanceAgingReportRow {
  associate_id?: number
  last_name?: string | null
  first_name?: string | null
  team_percentage?: string | null
  event_id?: string | number | null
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
  program_revenue?: number | string | null
  advance_placement_fee?: number | string | null
  placement_fee_due?: number | string | null
}

export interface AdvanceAgingReportGroup {
  name: string
  data: AdvanceAgingReportRow[]
}

interface Props {
  groups: AdvanceAgingReportGroup[]
  loading: boolean
}

function fmtDate(d?: string | null) {
  return d ?? '—'
}

function str(v?: string | number | null) {
  return v ?? '—'
}

const COLS = [
  'Event ID',
  'Added On',
  'Start Date',
  'End Date',
  'Terms',
  'Program Name',
  'Client',
  'Property',
  'Sales Contact',
  'Sales Phone',
  'Sales Email',
  'Program Revenue',
  'Advance Placement Fee',
  'Placement Fee Due',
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

export default function AdvanceAgingReportTable({ groups: groupsProp, loading }: Props) {
  const groups = Array.isArray(groupsProp) ? groupsProp : []
  const [collapsed, setCollapsed] = useState<Set<number>>(new Set())

  function toggleGroup(i: number) {
    setCollapsed(prev => {
      const next = new Set(prev)
      if (next.has(i)) next.delete(i)
      else next.add(i)
      return next
    })
  }

  let offset = 0
  const groupOffsets = groups.map(g => {
    const start = offset
    offset += Array.isArray(g.data) ? g.data.length : 0
    return start
  })
  const totalCount = offset

  return (
    <div data-testid="advance-aging-report-results" className="bg-white rounded-xl shadow-sm border border-slate-200/60 overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-100 bg-amber-50/50 flex items-center gap-2.5">
        <span className="text-[11px] font-bold uppercase tracking-widest text-amber-700">Advance Aging Report Results</span>
        {!loading && (
          <span data-testid="advance-aging-report-count" className="ml-auto text-[11px] text-slate-400">{totalCount} record{totalCount === 1 ? '' : 's'}</span>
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

          {loading ? (
            <tbody className="divide-y divide-slate-50">
              {Array.from({ length: 6 }).map((_, i) => <SkeletonRow key={i} />)}
            </tbody>
          ) : totalCount === 0 ? (
            <tbody>
              <tr>
                <td colSpan={COLS.length} className="px-5 py-10 text-center text-[13px] text-slate-400">
                  No records found for the selected criteria.
                </td>
              </tr>
            </tbody>
          ) : (
            groups.map((group, gi) => {
              const isCollapsed = collapsed.has(gi)
              const rows = Array.isArray(group.data) ? group.data : []
              const baseIndex = groupOffsets[gi]

              return (
                <tbody key={gi} className="divide-y divide-slate-50">
                  <tr
                    data-testid={`advance-aging-report-group-${gi}`}
                    onClick={() => toggleGroup(gi)}
                    className="bg-slate-50/80 hover:bg-slate-100/80 cursor-pointer transition-colors"
                  >
                    <td colSpan={COLS.length} className="px-3.5 py-2.5">
                      <div className="flex items-center gap-2 font-semibold text-slate-700">
                        {isCollapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
                        <span>Associate: {group.name}</span>
                        <span className="text-slate-400 font-normal">({rows.length})</span>
                      </div>
                    </td>
                  </tr>
                  {!isCollapsed && rows.map((row, ri) => {
                    const idx = baseIndex + ri
                    return (
                      <tr key={idx} data-testid={`advance-aging-report-row-${idx}`} className="hover:bg-slate-50/60 transition-colors">
                        <td className="px-3.5 py-3 font-medium text-slate-800 whitespace-nowrap">{str(row.event_id)}</td>
                        <td className="px-3.5 py-3 text-slate-600 whitespace-nowrap">{fmtDate(row.added_on)}</td>
                        <td className="px-3.5 py-3 text-slate-600 whitespace-nowrap">{fmtDate(row.start_date)}</td>
                        <td className="px-3.5 py-3 text-slate-600 whitespace-nowrap">{fmtDate(row.end_date)}</td>
                        <td className="px-3.5 py-3 text-slate-600">{str(row.program_term)}</td>
                        <td className="px-3.5 py-3 text-slate-600">{str(row.event_title)}</td>
                        <td className="px-3.5 py-3 text-slate-600">{str(row.client)}</td>
                        <td className="px-3.5 py-3 text-slate-600">{str(row.property)}</td>
                        <td className="px-3.5 py-3 text-slate-600 whitespace-nowrap">{str(row.sales_contact)}</td>
                        <td className="px-3.5 py-3 text-slate-600 whitespace-nowrap">{str(row.sales_phone)}</td>
                        <td className="px-3.5 py-3 text-slate-600">{str(row.sales_email)}</td>
                        <td className="px-3.5 py-3 text-slate-600 text-right whitespace-nowrap">{formatCurrency(row.program_revenue)}</td>
                        <td className="px-3.5 py-3 text-slate-600 text-right whitespace-nowrap">{formatCurrency(row.advance_placement_fee)}</td>
                        <td className="px-3.5 py-3 font-semibold text-slate-800 text-right whitespace-nowrap">{formatCurrency(row.placement_fee_due)}</td>
                      </tr>
                    )
                  })}
                </tbody>
              )
            })
          )}
        </table>
      </div>
    </div>
  )
}
