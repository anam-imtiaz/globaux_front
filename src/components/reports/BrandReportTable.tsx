'use client'

import React from 'react'
import clsx from 'clsx'
import { arStatusStyle, formatCurrency, REPORT_SCROLL_BOX, REPORT_STICKY_HEAD } from './reportFormat'

export interface BrandDataItem {
  id?: string | number
  brand_id?: number
  sub_brand_id?: number
  brand_title?: string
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

export interface SubBrandGroup {
  sub_brand_name: string
  total_original_revenue: number | string
  total_current_revenue: number | string
  data: BrandDataItem[]
}

export interface BrandGroup {
  name: string
  total_original_revenue: number | string
  total_current_revenue: number | string
  grand_original_revenue: number | string
  grand_current_revenue: number | string
  data?: BrandDataItem[]
  sub_brand_data?: SubBrandGroup[]
}

interface Props {
  brands: BrandGroup[]
  loading: boolean
}

// Matches Event::STATUS_CANCELLED in the backend.
const CANCELLED_STATUS = 99

function isCancelled(item: BrandDataItem) {
  return item.booking_status === CANCELLED_STATUS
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
  { label: 'Booking ID',       align: 'left'  },
  { label: 'Brand Type',       align: 'left'  },
  { label: 'Booking Date',     align: 'left'  },
  { label: 'Property',         align: 'left'  },
  { label: 'Client',           align: 'left'  },
  { label: 'Start Date',       align: 'left'  },
  { label: 'End Date',         align: 'left'  },
  { label: 'Orig. Qty',        align: 'right' },
  { label: 'Orig. Revenue',    align: 'right' },
  { label: 'Placement Fee %',  align: 'right' },
  { label: 'Total Fee',        align: 'right' },
  { label: 'Curr. Qty',        align: 'right' },
  { label: 'Curr. Revenue',    align: 'right' },
  { label: 'Total Fee Received', align: 'right' },
  { label: 'Fee Rec. Date',    align: 'left'  },
  { label: 'AR Status',        align: 'left'  },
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

function DataRow({ item, index, brandType }: { item: BrandDataItem; index: number; brandType: 'Major Brand' | 'Sub Brand' }) {
  const cancelled = isCancelled(item)
  return (
    <tr data-testid={`brand-report-row-${index}`} className="hover:bg-slate-50/60 transition-colors border-b border-slate-100 last:border-0">
      <td className="px-3.5 py-2.5 font-medium text-slate-800 whitespace-nowrap">{str(item.id)}</td>
      <td className="px-3.5 py-2.5 text-slate-500 whitespace-nowrap">{brandType}</td>
      <td className="px-3.5 py-2.5 text-slate-600 whitespace-nowrap">{str(item.added_on)}</td>
      <td className="px-3.5 py-2.5 text-slate-600 max-w-[220px]">{str(item.property)}</td>
      <td className="px-3.5 py-2.5 text-slate-600 max-w-[180px]">{str(item.client)}</td>
      <td className="px-3.5 py-2.5 text-slate-600 whitespace-nowrap">{str(item.start_date)}</td>
      <td className="px-3.5 py-2.5 text-slate-600 whitespace-nowrap">{str(item.end_date)}</td>
      <td className="px-3.5 py-2.5 text-slate-600 text-right whitespace-nowrap">{cancelled ? '' : str(item.original_quantity)}</td>
      <td className="px-3.5 py-2.5 text-slate-600 text-right whitespace-nowrap">{formatCurrency(item.original_revenue)}</td>
      <td className="px-3.5 py-2.5 text-slate-600 text-right whitespace-nowrap">{fmtPct(item.percent_fee)}</td>
      <td className="px-3.5 py-2.5 text-slate-600 text-right whitespace-nowrap">{formatCurrency(cancelled ? 0 : item.program_fee)}</td>
      <td className="px-3.5 py-2.5 text-slate-600 text-right whitespace-nowrap">{cancelled ? '' : str(item.current_quantity)}</td>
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

function GroupHeaderRow({ label, testId, emphasis }: { label: string; testId: string; emphasis: 'major' | 'sub' }) {
  return (
    <tr data-testid={testId} className={emphasis === 'major' ? 'border-y border-blue-200 bg-blue-600' : 'border-y border-slate-200 bg-slate-50'}>
      <td colSpan={COL_COUNT} className={emphasis === 'major' ? 'px-4 py-2.5' : 'px-4 py-2'}>
        <span className={emphasis === 'major'
          ? 'text-[12px] font-bold text-white uppercase tracking-wide'
          : 'text-[11.5px] font-semibold text-slate-600'}
        >
          {label}
        </span>
      </td>
    </tr>
  )
}

// Renders a subtotal/total row aligned under the Orig. Revenue and Curr. Revenue
// columns, matching the legacy report's Major Brand Total / Sub Brand Total /
// grand Total rows — everything else is left blank on purpose.
function GroupTotalRow({
  label,
  origRevenue,
  currRevenue,
  testId,
  emphasis = 'subtotal',
}: {
  label: string
  origRevenue?: number | string
  currRevenue?: number | string
  testId: string
  emphasis?: 'subtotal' | 'grand'
}) {
  const isGrand = emphasis === 'grand'
  const textClass = isGrand ? 'text-[12.5px] font-bold text-blue-800' : 'text-[12px] font-bold text-slate-700'
  return (
    <tr data-testid={testId} className={clsx('border-b', isGrand ? 'bg-blue-50/60 border-blue-100' : 'bg-slate-50/70 border-slate-100')}>
      <td colSpan={3} className="px-3.5 py-2.5">
        <span className={textClass}>{label}</span>
      </td>
      <td colSpan={5} />
      <td className="px-3.5 py-2.5 text-right whitespace-nowrap"><span className={textClass}>{formatCurrency(origRevenue)}</span></td>
      <td colSpan={3} />
      <td className="px-3.5 py-2.5 text-right whitespace-nowrap"><span className={textClass}>{formatCurrency(currRevenue)}</span></td>
      <td colSpan={3} />
    </tr>
  )
}

function countTotalRows(brands: BrandGroup[]) {
  let total = 0
  for (const b of brands) {
    if (b.data) total += b.data.length
    if (b.sub_brand_data) {
      for (const s of b.sub_brand_data) total += s.data.length
    }
  }
  return total
}

export default function BrandReportTable({ brands, loading }: Props) {
  const safeBrands = Array.isArray(brands) ? brands : []
  const totalRows = countTotalRows(safeBrands)
  let rowIndex = -1

  return (
    <div data-testid="brand-report-results" className="bg-white rounded-xl shadow-sm border border-slate-200/60 overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-100 bg-blue-50/50 flex items-center gap-2.5">
        <span className="text-[11px] font-bold uppercase tracking-widest text-blue-700">Brand Report Results</span>
        {!loading && (
          <span data-testid="brand-report-count" className="ml-auto text-[11px] text-slate-400">
            {safeBrands.length} brand{safeBrands.length === 1 ? '' : 's'} · {totalRows} booking{totalRows === 1 ? '' : 's'}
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
            ) : safeBrands.length === 0 ? (
              <tr>
                <td colSpan={COL_COUNT} className="px-5 py-10 text-center text-[13px] text-slate-400">
                  No records found for the selected criteria.
                </td>
              </tr>
            ) : (
              safeBrands.map((brand, bi) => {
                const grandOrig = brand.grand_original_revenue ?? brand.total_original_revenue
                const grandCurr = brand.grand_current_revenue ?? brand.total_current_revenue

                return (
                  <React.Fragment key={`brand-${bi}`}>
                    <GroupHeaderRow label={`Major Brand: ${brand.name}`} testId={`brand-report-brand-${bi}`} emphasis="major" />

                    {brand.data?.map((item, ii) => {
                      rowIndex += 1
                      return <DataRow key={`d-${bi}-${ii}`} item={item} index={rowIndex} brandType="Major Brand" />
                    })}

                    <GroupTotalRow
                      key={`bt-${bi}`}
                      label="Major Brand Total:"
                      origRevenue={brand.total_original_revenue}
                      currRevenue={brand.total_current_revenue}
                      testId={`brand-report-brand-${bi}-subtotal`}
                    />

                    {brand.sub_brand_data?.map((sub, si) => (
                      <React.Fragment key={`sub-${bi}-${si}`}>
                        <GroupHeaderRow label={`Sub Brand: ${sub.sub_brand_name}`} testId={`brand-report-subbrand-${bi}-${si}`} emphasis="sub" />
                        {sub.data.map((item, ii) => {
                          rowIndex += 1
                          return <DataRow key={`sd-${bi}-${si}-${ii}`} item={item} index={rowIndex} brandType="Sub Brand" />
                        })}
                        <GroupTotalRow
                          label="Sub Brand Total:"
                          origRevenue={sub.total_original_revenue}
                          currRevenue={sub.total_current_revenue}
                          testId={`brand-report-subbrand-${bi}-${si}-subtotal`}
                        />
                      </React.Fragment>
                    ))}

                    <GroupTotalRow
                      label={`${brand.name} Total:`}
                      origRevenue={grandOrig}
                      currRevenue={grandCurr}
                      testId={`brand-report-brand-${bi}-total`}
                      emphasis="grand"
                    />
                  </React.Fragment>
                )
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
