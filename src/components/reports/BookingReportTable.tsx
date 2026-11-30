'use client'

import React from 'react'
import clsx from 'clsx'
import { arStatusStyle, formatCurrency, REPORT_SCROLL_BOX, REPORT_STICKY_HEAD } from './reportFormat'

export interface BookingReportRow {
  booking_id: string
  associate_id?: number | string
  booking_date: string
  property: string
  client: string
  start_date: string
  end_date: string
  original_quantity: number
  original_revenue: number
  placement_fee_pct: number
  total_fee: number
  current_quantity: number
  current_revenue: number
  total_fee_received: number
  fee_received_date: string
  leadership_fee: number
  team_pct: number
  revenue_associate: string
  associate_revenue: number
  associate_fee: number
  associate_fee_received: number
  balance_due: number
  ar_status: string
  booking_status?: number
  region: 'us' | 'international'
}

// Matches Event::STATUS_CANCELLED in the backend.
const CANCELLED_STATUS = 99

function isCancelled(row: BookingReportRow) {
  return row.booking_status === CANCELLED_STATUS
}

interface AssociateSubtotal {
  original_quantity: number
  original_revenue: number
  total_fee: number
  current_quantity: number
  current_revenue: number
  total_fee_received: number
  leadership_fee: number
  associate_revenue: number
  associate_fee: number
  associate_fee_received: number
  balance_due: number
}

function emptySubtotal(): AssociateSubtotal {
  return {
    original_quantity: 0, original_revenue: 0, total_fee: 0, current_quantity: 0,
    current_revenue: 0, total_fee_received: 0, leadership_fee: 0,
    associate_revenue: 0, associate_fee: 0, associate_fee_received: 0, balance_due: 0,
  }
}

interface AssociateGroup {
  name: string
  rows: BookingReportRow[]
  subtotal: AssociateSubtotal
}

// Groups all rows sharing a `revenue_associate`, regardless of where they fall in the
// list. The backend can emit an associate's bookings as more than one group (e.g. once
// per source query it merged), which previously rendered as duplicate "Associate: X"
// header/subtotal blocks for the same person — this merges those into a single section.
// Cancelled bookings are excluded from the subtotal, matching how the backend skips them
// when accumulating its own totals.
function groupByAssociate(rows: BookingReportRow[]): AssociateGroup[] {
  const groups: AssociateGroup[] = []
  const byName = new Map<string, AssociateGroup>()
  for (const row of rows) {
    const name = row.revenue_associate || ''
    let group = byName.get(name)
    if (!group) {
      group = { name, rows: [], subtotal: emptySubtotal() }
      byName.set(name, group)
      groups.push(group)
    }
    group.rows.push(row)
    addToSubtotal(group.subtotal, row)
  }
  return groups
}

function addToSubtotal(subtotal: AssociateSubtotal, row: BookingReportRow) {
  if (isCancelled(row)) return
  subtotal.original_quantity += row.original_quantity || 0
  subtotal.original_revenue += row.original_revenue || 0
  subtotal.total_fee += row.total_fee || 0
  subtotal.current_quantity += row.current_quantity || 0
  subtotal.current_revenue += row.current_revenue || 0
  subtotal.total_fee_received += row.total_fee_received || 0
  subtotal.leadership_fee += row.leadership_fee || 0
  subtotal.associate_revenue += row.associate_revenue || 0
  subtotal.associate_fee += row.associate_fee || 0
  subtotal.associate_fee_received += row.associate_fee_received || 0
  subtotal.balance_due += row.balance_due || 0
}

// Region-wide total across every associate group, cancelled bookings excluded.
function grandTotal(rows: BookingReportRow[]): AssociateSubtotal {
  const total = emptySubtotal()
  for (const row of rows) addToSubtotal(total, row)
  return total
}

function fmtDate(d?: string | null) {
  if (!d) return '—'
  return new Date(d).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
}

function fmtPct(n: number) {
  if (n == null) return '—'
  return `${n}%`
}

const COLUMNS = [
  'Booking ID', 'Booking Date', 'Property', 'Client', 'Start Date', 'End Date',
  'Orig. Qty', 'Orig. Revenue', 'Placement Fee %', 'Total Fee',
  'Curr. Qty', 'Curr. Revenue', 'Total Fee Received', 'Fee Received Date',
  'Leadership Fee', 'Team %', 'Associate Revenue', 'Associate Fee',
  'Assoc. Fee Received', 'Balance Due', 'AR Status',
]

function DataRow({ row, index }: { row: BookingReportRow; index: number }) {
  const cancelled = isCancelled(row)
  return (
    <tr data-testid={`booking-report-row-${index}`} className="border-b border-slate-50 hover:bg-slate-50/60 transition-colors">
      <td className="px-3 py-3 whitespace-nowrap">
        <span className="text-[12px] font-mono text-slate-500">{row.booking_id}</span>
      </td>
      <td className="px-3 py-3 whitespace-nowrap">
        <span className="text-[12px] text-slate-600">{fmtDate(row.booking_date)}</span>
      </td>
      <td className="px-3 py-3 whitespace-nowrap">
        <span className="text-[12px] text-slate-700 font-medium">{row.property || '—'}</span>
      </td>
      <td className="px-3 py-3 whitespace-nowrap">
        <span className="text-[12px] text-slate-700">{row.client || '—'}</span>
      </td>
      <td className="px-3 py-3 whitespace-nowrap">
        <span className="text-[12px] text-slate-500">{fmtDate(row.start_date)}</span>
      </td>
      <td className="px-3 py-3 whitespace-nowrap">
        <span className="text-[12px] text-slate-500">{fmtDate(row.end_date)}</span>
      </td>
      <td className="px-3 py-3 whitespace-nowrap text-right">
        <span className="text-[12px] text-slate-600">{cancelled ? '' : row.original_quantity ?? '—'}</span>
      </td>
      <td className="px-3 py-3 whitespace-nowrap text-right">
        <span className="text-[12px] text-slate-600">{formatCurrency(row.original_revenue)}</span>
      </td>
      <td className="px-3 py-3 whitespace-nowrap text-right">
        <span className="text-[12px] text-slate-600">{fmtPct(row.placement_fee_pct)}</span>
      </td>
      <td className="px-3 py-3 whitespace-nowrap text-right">
        <span className="text-[12px] text-slate-700 font-medium">{formatCurrency(cancelled ? 0 : row.total_fee)}</span>
      </td>
      <td className="px-3 py-3 whitespace-nowrap text-right">
        <span className="text-[12px] text-slate-600">{cancelled ? '' : row.current_quantity ?? '—'}</span>
      </td>
      <td className="px-3 py-3 whitespace-nowrap text-right">
        <span className="text-[12px] text-slate-600">{formatCurrency(row.current_revenue)}</span>
      </td>
      <td className="px-3 py-3 whitespace-nowrap text-right">
        <span className="text-[12px] text-slate-600">{formatCurrency(row.total_fee_received)}</span>
      </td>
      <td className="px-3 py-3 whitespace-nowrap">
        <span className="text-[12px] text-slate-500">{fmtDate(row.fee_received_date)}</span>
      </td>
      <td className="px-3 py-3 whitespace-nowrap text-right">
        <span className="text-[12px] text-slate-600">{formatCurrency(row.leadership_fee)}</span>
      </td>
      <td className="px-3 py-3 whitespace-nowrap text-right">
        <span className="text-[12px] text-slate-600">{fmtPct(row.team_pct)}</span>
      </td>
      <td className="px-3 py-3 whitespace-nowrap text-right">
        <span className="text-[12px] text-slate-600">{formatCurrency(cancelled ? 0 : row.associate_revenue)}</span>
      </td>
      <td className="px-3 py-3 whitespace-nowrap text-right">
        <span className="text-[12px] text-slate-600">{formatCurrency(cancelled ? 0 : row.associate_fee)}</span>
      </td>
      <td className="px-3 py-3 whitespace-nowrap text-right">
        <span className="text-[12px] text-slate-600">{formatCurrency(cancelled ? 0 : row.associate_fee_received)}</span>
      </td>
      <td className="px-3 py-3 whitespace-nowrap text-right">
        <span className={clsx('text-[12px] font-semibold', !cancelled && row.balance_due > 0 ? 'text-red-600' : 'text-emerald-600')}>
          {formatCurrency(cancelled ? 0 : row.balance_due)}
        </span>
      </td>
      <td className="px-3 py-3 whitespace-nowrap">
        <span className={clsx('text-[11px] font-semibold px-2.5 py-1 rounded-full', arStatusStyle(row.ar_status))}>
          {row.ar_status || '—'}
        </span>
      </td>
    </tr>
  )
}

function AssociateHeaderRow({ name }: { name: string }) {
  return (
    <tr className="bg-slate-50/40">
      <td colSpan={COLUMNS.length} className="px-3 py-2">
        <span className="text-[12px] font-bold text-slate-600">Associate: {name || '—'}</span>
      </td>
    </tr>
  )
}

function TotalRow({ subtotal, testId, label, rowClass, textClass }: {
  subtotal: AssociateSubtotal
  testId: string
  label: string
  rowClass: string
  textClass: string
}) {
  const cell = (v: React.ReactNode) => (
    <td className="px-3 py-2.5 whitespace-nowrap text-right"><span className={clsx('text-[12px] font-bold', textClass)}>{v}</span></td>
  )
  return (
    <tr data-testid={testId} className={rowClass}>
      <td colSpan={6} className="px-3 py-2.5">
        <span className={clsx('text-[12px] font-bold', textClass)}>{label}</span>
      </td>
      {cell(subtotal.original_quantity)}
      {cell(formatCurrency(subtotal.original_revenue))}
      <td />
      {cell(formatCurrency(subtotal.total_fee))}
      {cell(subtotal.current_quantity)}
      {cell(formatCurrency(subtotal.current_revenue))}
      {cell(formatCurrency(subtotal.total_fee_received))}
      <td />
      {cell(formatCurrency(subtotal.leadership_fee))}
      <td />
      {cell(formatCurrency(subtotal.associate_revenue))}
      {cell(formatCurrency(subtotal.associate_fee))}
      {cell(formatCurrency(subtotal.associate_fee_received))}
      {cell(formatCurrency(subtotal.balance_due))}
      <td />
    </tr>
  )
}

function AssociateSubtotalRow({ subtotal, testId }: { subtotal: AssociateSubtotal; testId: string }) {
  return (
    <TotalRow
      subtotal={subtotal} testId={testId} label="Associate Total:"
      rowClass="bg-slate-50/70 border-b border-slate-100" textClass="text-slate-700"
    />
  )
}

interface SectionProps {
  rows: BookingReportRow[]
  loading: boolean
  title: string
  /** Prefix for the section's test ids: `booking-report-${region}-section` / `-count`. */
  region: 'us' | 'intl'
  titleClass: string
  bandClass: string
}

// One <tbody> per region inside the shared table: a title band (with record count)
// followed by that region's associate groups. Both regions sit under the single
// column header row in BookingReportTable.
function SectionBody({ rows, loading, title, region, titleClass, bandClass }: SectionProps) {
  const groups = groupByAssociate(rows)
  let rowIndex = 0

  return (
    <tbody data-testid={`booking-report-${region}-section`}>
      <tr className={clsx('border-y border-slate-100', bandClass)}>
        <td colSpan={COLUMNS.length} className="p-0">
          {/* sticky so the title stays in view while the wide table scrolls sideways */}
          <div className="sticky left-0 inline-flex items-center gap-3 px-5 py-3">
            <span className={clsx('text-[11px] font-bold uppercase tracking-widest', titleClass)}>{title}</span>
            {!loading && (
              <span data-testid={`booking-report-${region}-count`} className="text-[11px] text-slate-400">
                {rows.length} record{rows.length === 1 ? '' : 's'}
              </span>
            )}
          </div>
        </td>
      </tr>
      {loading ? (
        Array.from({ length: 4 }).map((_, i) => (
          <tr key={i} className="border-b border-slate-50">
            {COLUMNS.map((_, j) => (
              <td key={j} className="px-3 py-3">
                <div className="h-3 bg-slate-100 rounded animate-pulse" style={{ width: j % 3 === 0 ? 48 : j % 3 === 1 ? 80 : 64 }} />
              </td>
            ))}
          </tr>
        ))
      ) : rows.length === 0 ? (
        <tr>
          <td colSpan={COLUMNS.length} className="px-5 py-10 text-[13px] text-slate-400">
            <span className="sticky left-5">No records found.</span>
          </td>
        </tr>
      ) : groups.map((group, gi) => (
        <React.Fragment key={gi}>
          <AssociateHeaderRow name={group.name} />
          {group.rows.map(row => {
            const el = <DataRow key={rowIndex} row={row} index={rowIndex} />
            rowIndex++
            return el
          })}
          <AssociateSubtotalRow subtotal={group.subtotal} testId={`booking-report-subtotal-${gi}`} />
        </React.Fragment>
      ))}
      {!loading && rows.length > 0 && (
        <TotalRow
          subtotal={grandTotal(rows)} testId={`booking-report-${region}-grand-total`}
          label={`${title} Grand Total:`}
          rowClass={clsx('border-y-2 border-slate-200', bandClass)} textClass={titleClass}
        />
      )}
    </tbody>
  )
}

interface Props {
  usRows: BookingReportRow[]
  intlRows: BookingReportRow[]
  loading: boolean
}

export default function BookingReportTable({ usRows, intlRows, loading }: Props) {
  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200/60 overflow-hidden">
      <div className={REPORT_SCROLL_BOX}>
        <table className="w-full min-w-[1900px]">
          {/* One header row shared by both regions */}
          <thead className={REPORT_STICKY_HEAD}>
            <tr>
              {COLUMNS.map((h, i) => (
                <th
                  key={i}
                  className="px-3 py-2.5 text-left text-[10.5px] font-semibold text-slate-400 uppercase tracking-wider whitespace-nowrap"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <SectionBody
            rows={usRows} loading={loading} title="United States Booking" region="us"
            titleClass="text-blue-700" bandClass="bg-blue-50/50"
          />
          <SectionBody
            rows={intlRows} loading={loading} title="International Booking" region="intl"
            titleClass="text-violet-700" bandClass="bg-violet-50/50"
          />
        </table>
      </div>
    </div>
  )
}
