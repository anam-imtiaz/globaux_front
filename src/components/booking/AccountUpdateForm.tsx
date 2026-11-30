'use client'

import React, { useCallback, useEffect, useState } from 'react'
import {
  AlertCircle, Save, Hash, Building2, DollarSign, Briefcase,
  Calendar, GitBranch, MapPin, Globe, MessageSquare, CreditCard,
  Banknote, Trash2, Percent,
} from 'lucide-react'
import { API_BASE, getToken } from '@/lib/auth'
import type { PickupBooking } from './PickupForm'

interface ApiCountry { id: number; country_name: string }

export interface AccountUpdateBooking extends PickupBooking {}

interface AccountEntry {
  id: number
  event_id?: number | null
  user_id?: number | null
  payment_type?: string | null
  amount_received?: number | string | null
  comments?: string | null
  created_at?: string | null
  updated_at?: string | null
}

interface EntriesTotals {
  total_received: number
  advance_due: number
  balance_due: number
}

const readInput = 'w-full pl-9 pr-3 h-10 text-[13px] border border-slate-100 rounded-lg bg-slate-50 text-slate-500 cursor-not-allowed'
const editInput = 'w-full pl-9 pr-3 h-10 text-[13px] border border-slate-200 rounded-lg bg-white focus:border-amber-400 focus:outline-none focus:ring-1 focus:ring-amber-100 transition-all placeholder:text-slate-300'
const editSelect = 'w-full pl-9 pr-3 h-10 text-[13px] border border-slate-200 rounded-lg bg-white focus:border-amber-400 focus:outline-none focus:ring-1 focus:ring-amber-100 transition-all appearance-none'
const lbl = 'block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1'
const iconCls = 'absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none'

function Field({ icon: Icon, children }: { icon: React.ElementType; children: React.ReactNode }) {
  return (
    <div className="relative">
      <Icon size={13} className={iconCls} />
      {children}
    </div>
  )
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="text-[11px] font-bold text-slate-400 uppercase tracking-widest mb-4 pb-2 border-b border-slate-100">
      {children}
    </h3>
  )
}

function fmtDate(d?: string | null) {
  if (!d) return '—'
  return new Date(d).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
}

function fmt(n: number) {
  return n.toFixed(2)
}

const PAYMENT_TYPES = [
  'Fee',
  'Advance',
  'Misc',
]

interface Props {
  booking: AccountUpdateBooking
  onCancel: () => void
}

export default function AccountUpdateForm({ booking, onCancel }: Props) {
  const [amountReceived, setAmountReceived] = useState('')
  const [paymentType, setPaymentType] = useState('')
  const [arComments, setArComments] = useState('')
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  const [entries, setEntries] = useState<AccountEntry[]>([])
  const [totals, setTotals] = useState<EntriesTotals>({ total_received: 0, advance_due: 0, balance_due: 0 })
  const [entriesLoading, setEntriesLoading] = useState(true)
  const [entriesError, setEntriesError] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<number | null>(null)
  const [countries, setCountries] = useState<ApiCountry[]>([])

  const brandTitle    = booking.brand?.title    ?? '—'
  const subBrandTitle = booking.sub_brand?.title ?? null
  const propertyTitle = booking.property?.title  ?? '—'
  const currencyLabel = booking.currency
    ? `${booking.currency.currency_code} — ${booking.currency.currency_name}`
    : '—'
  const bookingDate = fmtDate(booking.booking_date ?? booking.created_at)
  const stateVal    = booking.state ?? '—'
  const countryVal  = countries.find(c => c.id === booking.country_id)?.country_name ?? '—'
  const programName   = booking.program_name ?? booking.title ?? '—'
  const bookingItems: any[] = (booking.booking_items ?? []) as any[]
  const placementFee  = (booking as any).percent_fee ?? null

  const fetchEntries = useCallback(async () => {
    setEntriesLoading(true)
    setEntriesError(null)
    try {
      const token = getToken()
      const res = await fetch(
        `${API_BASE}/api/events/${booking.id}/get-amount`,
        { headers: token ? { Authorization: `Bearer ${token}` } : {} },
      )
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setEntriesError(data?.message ?? `Failed to load account entries (${res.status}).`)
        return
      }
      const raw = data.account_details ?? data.account_detail ?? data.data ?? data.amounts ?? data.entries ?? data
      const list: AccountEntry[] = Array.isArray(raw) ? raw : (raw && raw.id ? [raw] : [])
      setEntries(list)

      const bItems: any[] = (booking.booking_items ?? []) as any[]
      const pFee = Number((booking as any).percent_fee ?? 0)
      const totalAmount = bItems.reduce((sum, item) =>
        sum + (Number(item.quantity) || 0) * (Number(item.commissionable_rate) || 0) * (pFee / 100),
      0)
      const totalReceived = list.reduce((s, e) => s + (Number(e.amount_received) || 0), 0)
      const advance = totalAmount * 0.5
      let advanceDue = 0
      let balanceDue = 0
      if (totalReceived < advance) advanceDue = advance - totalReceived
      if (totalReceived < totalAmount) balanceDue = totalAmount - totalReceived
      if ((booking as any).event_status === 99) balanceDue = 0
      setTotals({ total_received: totalReceived, advance_due: advanceDue, balance_due: balanceDue })
    } catch {
      setEntriesError('Unable to reach the server.')
    } finally {
      setEntriesLoading(false)
    }
  }, [booking])

  useEffect(() => {
    fetchEntries()
    const token = getToken()
    fetch(`${API_BASE}/api/countries`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then(r => r.json())
      .then(d => {
        const list: ApiCountry[] = Array.isArray(d) ? d : (d.countries ?? d.data ?? [])
        setCountries(list)
      })
      .catch(() => {})
  }, [fetchEntries])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSaveError(null)
    setSaving(true)
    try {
      const token = getToken()
      const res = await fetch(`${API_BASE}/api/events/${booking.id}/update-amount`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          amount_received: amountReceived ? Number(amountReceived) : null,
          payment_type:    paymentType || null,
          comments:        arComments  || null,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setSaveError(data?.message ?? 'Failed to save account update.')
        return
      }
      setAmountReceived('')
      setPaymentType('')
      setArComments('')
      fetchEntries()
    } catch {
      setSaveError('Unable to reach the server. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(entryId: number) {
    setDeletingId(entryId)
    try {
      const token = getToken()
      const res = await fetch(`${API_BASE}/api/events/${booking.id}/update-amount/${entryId}`, {
        method: 'DELETE',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      if (res.ok) fetchEntries()
    } catch { /* silent */ }
    finally { setDeletingId(null) }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-8">

      {/* ── Booking Details ────────────────────────────────────────────────── */}
      <div>
        <SectionTitle>Booking Details</SectionTitle>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={lbl}>Booking ID</label>
            <Field icon={Hash}>
              <input readOnly value={`#${booking.id}`} className={readInput} />
            </Field>
          </div>

          <div>
            <label className={lbl}>Booking Date</label>
            <Field icon={Calendar}>
              <input readOnly value={bookingDate} className={readInput} />
            </Field>
          </div>

          <div>
            <label className={lbl}>Major Brand</label>
            <Field icon={Building2}>
              <input readOnly value={brandTitle} className={readInput} />
            </Field>
          </div>

          {subBrandTitle && (
            <div>
              <label className={lbl}>Sub Brand</label>
              <Field icon={GitBranch}>
                <input readOnly value={subBrandTitle} className={readInput} />
              </Field>
            </div>
          )}

          <div>
            <label className={lbl}>Property</label>
            <Field icon={Building2}>
              <input readOnly value={propertyTitle} className={readInput} />
            </Field>
          </div>

          <div>
            <label className={lbl}>State</label>
            <Field icon={MapPin}>
              <input readOnly value={stateVal} className={readInput} />
            </Field>
          </div>

          <div>
            <label className={lbl}>Country</label>
            <Field icon={Globe}>
              <input readOnly value={countryVal} className={readInput} />
            </Field>
          </div>

          <div>
            <label className={lbl}>Contract Currency</label>
            <Field icon={DollarSign}>
              <input readOnly value={currencyLabel} className={readInput} />
            </Field>
          </div>

          <div>
            <label className={lbl}>Program Name</label>
            <Field icon={Briefcase}>
              <input readOnly value={programName} className={readInput} />
            </Field>
          </div>

          <div>
            <label className={lbl}>Start Date</label>
            <Field icon={Calendar}>
              <input readOnly value={fmtDate(booking.start_date)} className={readInput} />
            </Field>
          </div>

          <div>
            <label className={lbl}>End Date</label>
            <Field icon={Calendar}>
              <input readOnly value={fmtDate(booking.end_date)} className={readInput} />
            </Field>
          </div>
        </div>
      </div>

      {/* ── Revenue Details ───────────────────────────────────────────────── */}
      <div>
        <SectionTitle>Revenue Details</SectionTitle>

        {placementFee && (
          <div className="mb-4 max-w-xs">
            <label className={lbl}>Placement Fee</label>
            <Field icon={Percent}>
              <input readOnly value={placementFee} className={readInput} />
            </Field>
          </div>
        )}

        {bookingItems.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-[12px]">
              <thead>
                <tr className="border-b border-slate-100">
                  {['Booked Items', 'Quantity', 'Contracted Rate', 'Commissionable Rate', 'Fee %'].map(h => (
                    <th key={h} className="px-3 py-2 text-left text-[10px] font-bold text-slate-400 uppercase tracking-wider whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {bookingItems.map((item, i) => (
                  <tr key={i} className="border-b border-slate-50 hover:bg-slate-50/60">
                    <td className="px-3 py-2.5 text-slate-600 font-medium">
                      {item.revenue_type?.title ?? item.revenue_type?.name ?? item.book_item ?? '—'}
                    </td>
                    <td className="px-3 py-2.5 text-slate-500">{item.quantity ?? '—'}</td>
                    <td className="px-3 py-2.5 text-slate-500">{item.contracted_rate ?? '—'}</td>
                    <td className="px-3 py-2.5 text-slate-500">{item.commissionable_rate ?? '—'}</td>
                    <td className="px-3 py-2.5 text-slate-500">{placementFee ? `${placementFee}%` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-[13px] text-slate-400">No revenue items found.</p>
        )}
      </div>

      {/* ── Associate Comments ────────────────────────────────────────────── */}
      <div>
        <SectionTitle>Associate Comments</SectionTitle>
        <div className="relative">
          <MessageSquare size={13} className="absolute left-3 top-3 text-slate-400 pointer-events-none" />
          <textarea
            readOnly
            value={booking.associate_comments ?? ''}
            rows={3}
            placeholder="No associate comments."
            className="w-full pl-9 pr-3 py-2.5 text-[13px] border border-slate-100 rounded-lg bg-slate-50 text-slate-500 cursor-not-allowed resize-none placeholder:text-slate-300"
          />
        </div>
      </div>

      {/* ── Account Details ───────────────────────────────────────────────── */}
      <div>
        <SectionTitle>Account Details</SectionTitle>

        {/* Entries table */}
        <div className="rounded-xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50">
                  {['Date', 'Type', 'Comments', 'Amount', 'Action'].map(h => (
                    <th key={h} className="px-4 py-3 text-left text-[10px] font-bold text-slate-400 uppercase tracking-wider whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {entriesLoading ? (
                  Array.from({ length: 3 }).map((_, i) => (
                    <tr key={i} className="border-b border-slate-50">
                      {Array.from({ length: 5 }).map((_, j) => (
                        <td key={j} className="px-4 py-3">
                          <div className="h-3 bg-slate-100 rounded animate-pulse" />
                        </td>
                      ))}
                    </tr>
                  ))
                ) : entriesError ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-6">
                      <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3">
                        <AlertCircle size={14} className="text-red-500 mt-0.5 shrink-0" />
                        <div className="flex-1">
                          <p className="text-[13px] text-red-700">{entriesError}</p>
                          <button
                            type="button"
                            onClick={fetchEntries}
                            className="text-[12px] font-semibold text-red-700 underline underline-offset-2 mt-1 hover:text-red-800"
                          >
                            Retry
                          </button>
                        </div>
                      </div>
                    </td>
                  </tr>
                ) : entries.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-[13px] text-slate-400">
                      No account entries yet.
                    </td>
                  </tr>
                ) : (
                  entries.map(entry => (
                    <tr key={entry.id} className="border-b border-slate-50 hover:bg-slate-50/60 transition-colors">
                      <td className="px-4 py-3 text-[12px] text-slate-500 whitespace-nowrap">
                        {fmtDate(entry.created_at)}
                      </td>
                      <td className="px-4 py-3">
                        <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 ring-1 ring-amber-200">
                          {entry.payment_type ?? '—'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-[12px] text-slate-500 max-w-[240px] truncate">
                        {entry.comments ?? '—'}
                      </td>
                      <td className="px-4 py-3 text-[13px] font-semibold text-slate-700 whitespace-nowrap">
                        {entry.amount_received == null
                          ? '—'
                          : Number(entry.amount_received).toFixed(2)}
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          data-testid={`account-update-entry-${entry.id}-delete`}
                          onClick={() => handleDelete(entry.id)}
                          disabled={deletingId === entry.id}
                          className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 transition-all disabled:opacity-40"
                        >
                          {deletingId === entry.id
                            ? <span className="w-3.5 h-3.5 border-2 border-slate-300 border-t-slate-500 rounded-full animate-spin" />
                            : <Trash2 size={13} />}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Totals footer */}
          <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-2 px-5 py-3.5 bg-slate-50 border-t border-slate-100">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Balance Due:</span>
              <span className="text-[13px] font-bold text-slate-800">{fmt(totals.balance_due)}</span>
            </div>
            <div className="flex flex-wrap items-center gap-x-8 gap-y-2">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Total Received:</span>
                <span className="text-[13px] font-bold text-slate-800">{fmt(totals.total_received)}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Advance Due:</span>
                <span className="text-[13px] font-bold text-amber-600">{fmt(totals.advance_due)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Add entry form */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-6">
          <div>
            <label className={lbl}>Amount Received</label>
            <Field icon={Banknote}>
              <input
                data-testid="account-update-amount_received"
                type="number"
                min={0}
                step="0.01"
                value={amountReceived}
                onChange={e => setAmountReceived(e.target.value)}
                placeholder="0.00"
                className={editInput}
              />
            </Field>
          </div>

          <div>
            <label className={lbl}>Payment Type</label>
            <Field icon={CreditCard}>
              <select
                data-testid="account-update-payment_type"
                value={paymentType}
                onChange={e => setPaymentType(e.target.value)}
                className={editSelect}
              >
                <option value="">— Select —</option>
                {PAYMENT_TYPES.map(t => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </Field>
          </div>

          <div className="sm:col-span-2">
            <label className={lbl}>AR Comments</label>
            <div className="relative">
              <MessageSquare size={13} className="absolute left-3 top-3 text-slate-400 pointer-events-none" />
              <textarea
                data-testid="account-update-comments"
                value={arComments}
                onChange={e => setArComments(e.target.value)}
                placeholder="Enter accounts receivable comments…"
                rows={3}
                maxLength={1000}
                className="w-full pl-9 pr-3 py-2.5 text-[13px] border border-slate-200 rounded-lg bg-white focus:border-amber-400 focus:outline-none focus:ring-1 focus:ring-amber-100 transition-all placeholder:text-slate-300 resize-none"
              />
            </div>
          </div>
        </div>

        {saveError && (
          <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 mt-4">
            <AlertCircle size={14} className="text-red-500 mt-0.5 shrink-0" />
            <p data-testid="account-update-error" className="text-[13px] text-red-700 leading-snug">{saveError}</p>
          </div>
        )}

        <div className="flex justify-end mt-4">
          <button
            type="submit"
            data-testid="account-update-submit"
            disabled={saving}
            className="flex items-center gap-2 px-6 h-9 bg-amber-500 hover:bg-amber-600 text-white text-[13px] font-semibold rounded-lg shadow-sm shadow-amber-200 transition-all disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {saving
              ? <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              : <Save size={14} />}
            Save
          </button>
        </div>
      </div>

      {/* ── Actions ───────────────────────────────────────────────────────── */}
      <div className="flex items-center pt-5 border-t border-slate-100">
        <button
          type="button"
          onClick={onCancel}
          className="px-4 h-9 text-[13px] font-medium text-slate-500 hover:text-slate-700 transition-colors"
        >
          Back to Bookings
        </button>
      </div>

    </form>
  )
}
