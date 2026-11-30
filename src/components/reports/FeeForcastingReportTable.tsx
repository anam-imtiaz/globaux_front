'use client'

import { Fragment } from 'react'
import { REPORT_SCROLL_BOX, REPORT_STICKY_HEAD } from './reportFormat'

interface MonthData {
  [key: string]: number
}

interface YearData {
  actual_recieved: MonthData
  project_fee_recieved: MonthData
  actual_recieved_total: number
  project_fee_total: number
}

export interface AssociateEntry {
  name: string
  associate_total: number
  [year: string]: any
}

interface Props {
  associates: AssociateEntry[]
  grandTotal: number
  loading: boolean
}

const MONTHS = [
  { key: '1',  label: 'JAN' },
  { key: '2',  label: 'FEB' },
  { key: '3',  label: 'MAR' },
  { key: '4',  label: 'APR' },
  { key: '5',  label: 'MAY' },
  { key: '6',  label: 'JUN' },
  { key: '7',  label: 'JUL' },
  { key: '8',  label: 'AUG' },
  { key: '9',  label: 'SEP' },
  { key: '10', label: 'OCT' },
  { key: '11', label: 'NOV' },
  { key: '12', label: 'DEC' },
]

// Associate col + Year + Type + 12 months + Yearly Total
const TOTAL_COLS = 3 + MONTHS.length + 1

const USD = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

function fmtAmt(n?: number | null): string {
  if (n === null || n === undefined || n === 0) return '—'
  return USD.format(n)
}

function fmtTotal(n?: number | null): string {
  if (n === null || n === undefined) return '—'
  return USD.format(n)
}

function SkeletonRow() {
  return (
    <tr className="border-b border-slate-100">
      {Array.from({ length: TOTAL_COLS }).map((_, i) => (
        <td key={i} className="px-3.5 py-3">
          <div
            className="h-3.5 bg-slate-100 animate-pulse rounded-full"
            style={{ width: `${50 + (i * 11) % 40}%` }}
          />
        </td>
      ))}
    </tr>
  )
}

export default function FeeForcastingReportTable({ associates, grandTotal, loading }: Props) {
  const items = Array.isArray(associates) ? associates : []

  return (
    <div data-testid="fee-forecasting-report-results" className="bg-white rounded-xl shadow-sm border border-slate-200/60 overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-100 bg-blue-50/50 flex items-center gap-2.5">
        <span className="text-[11px] font-bold uppercase tracking-widest text-blue-700">
          Fee Forecasting Results
        </span>
        {!loading && (
          <span data-testid="fee-forecasting-report-count" className="ml-auto text-[11px] text-slate-400">
            {items.length} associate{items.length === 1 ? '' : 's'}
          </span>
        )}
      </div>

      <div className={REPORT_SCROLL_BOX}>
        <table className="w-full text-[12.5px]" style={{ minWidth: '1900px' }}>
          {/* Pinned to the top while scrolling down; the Associate cell is also pinned left. */}
          <thead className={REPORT_STICKY_HEAD}>
            <tr>
              <th className="px-3.5 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap sticky left-0 bg-slate-50 z-10 min-w-[200px]">
                Associate
              </th>
              <th className="px-3.5 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap w-14">
                Year
              </th>
              <th className="px-3.5 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap w-36">
                Type
              </th>
              {MONTHS.map(m => (
                <th
                  key={m.key}
                  className="px-3.5 py-2.5 text-right text-[11px] font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap"
                >
                  {m.label}
                </th>
              ))}
              <th className="px-3.5 py-2.5 text-right text-[11px] font-semibold uppercase tracking-wider text-blue-600 whitespace-nowrap bg-blue-50">
                YEARLY TOTAL
              </th>
            </tr>
          </thead>

          <tbody>
            {loading ? (
              Array.from({ length: 8 }).map((_, i) => <SkeletonRow key={i} />)
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={TOTAL_COLS} className="px-5 py-10 text-center text-[13px] text-slate-400">
                  No records found.
                </td>
              </tr>
            ) : (
              <>
                {items.map((associate, ai) => {
                  const years = Object.keys(associate)
                    .filter(k => /^\d{4}$/.test(k))
                    .sort()

                  return (
                    <Fragment key={ai}>
                      {/* Associate header */}
                      <tr data-testid={`fee-forecasting-report-associate-${ai}`} className="bg-slate-100 border-t-2 border-slate-300">
                        <td
                          colSpan={TOTAL_COLS - 1}
                          className="px-3.5 py-2 font-semibold text-slate-800 text-[13px] whitespace-nowrap sticky left-0 bg-slate-100 z-10"
                        >
                          {associate.name}
                        </td>
                        <td className="px-3.5 py-2 text-right font-bold text-blue-800 text-[13px] whitespace-nowrap tabular-nums bg-blue-100/60">
                          {fmtTotal(associate.associate_total)}
                        </td>
                      </tr>

                      {/* Year rows */}
                      {years.map(year => {
                        const yd: YearData = associate[year]
                        return (
                          <Fragment key={year}>
                            {/* Actual Received */}
                            <tr data-testid={`fee-forecasting-report-actual-${ai}-${year}`} className="hover:bg-slate-50/70 transition-colors border-t border-slate-100">
                              <td className="px-3.5 py-2.5 text-[11px] text-slate-400 whitespace-nowrap sticky left-0 bg-white z-10">
                                {associate.name}
                              </td>
                              <td className="px-3.5 py-2.5 text-slate-700 whitespace-nowrap font-medium">
                                {year}
                              </td>
                              <td className="px-3.5 py-2.5 whitespace-nowrap">
                                <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200">
                                  Actual Received
                                </span>
                              </td>
                              {MONTHS.map(m => (
                                <td
                                  key={m.key}
                                  className="px-3.5 py-2.5 text-right text-slate-600 whitespace-nowrap tabular-nums"
                                >
                                  {fmtAmt(yd?.actual_recieved?.[m.key])}
                                </td>
                              ))}
                              <td className="px-3.5 py-2.5 text-right font-semibold text-emerald-700 whitespace-nowrap tabular-nums bg-emerald-50/30">
                                {fmtTotal(yd?.actual_recieved_total)}
                              </td>
                            </tr>

                            {/* Projected Fee */}
                            <tr data-testid={`fee-forecasting-report-project-${ai}-${year}`} className="hover:bg-slate-50/70 transition-colors border-t border-slate-50">
                              <td className="px-3.5 py-2.5 text-[11px] text-slate-400 whitespace-nowrap sticky left-0 bg-white z-10">
                                {associate.name}
                              </td>
                              <td className="px-3.5 py-2.5 text-slate-700 whitespace-nowrap font-medium">
                                {year}
                              </td>
                              <td className="px-3.5 py-2.5 whitespace-nowrap">
                                <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 ring-1 ring-blue-200">
                                  Projected Fee
                                </span>
                              </td>
                              {MONTHS.map(m => (
                                <td
                                  key={m.key}
                                  className="px-3.5 py-2.5 text-right text-slate-600 whitespace-nowrap tabular-nums"
                                >
                                  {fmtAmt(yd?.project_fee_recieved?.[m.key])}
                                </td>
                              ))}
                              <td className="px-3.5 py-2.5 text-right font-semibold text-blue-700 whitespace-nowrap tabular-nums bg-blue-50/30">
                                {fmtTotal(yd?.project_fee_total)}
                              </td>
                            </tr>
                          </Fragment>
                        )
                      })}
                    </Fragment>
                  )
                })}

                {/* Grand Total — value in col 3 (Type position) so it's visible without scrolling right */}
                <tr data-testid="fee-forecasting-report-grand-total" className="border-t-2 border-blue-300 bg-blue-50">
                  <td className="px-3.5 py-3 font-bold text-blue-900 text-[13px] sticky left-0 bg-blue-50 z-10 whitespace-nowrap">
                    Grand Total
                  </td>
                  <td className="bg-blue-50" />
                  <td className="px-3.5 py-3 font-bold text-blue-900 text-[13px] whitespace-nowrap tabular-nums">
                    {fmtTotal(grandTotal)}
                  </td>
                  {MONTHS.map(m => <td key={m.key} className="bg-blue-50" />)}
                  <td className="bg-blue-50" />
                </tr>
              </>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
