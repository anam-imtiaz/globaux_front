'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  ArrowLeft, AlertCircle, Hash, Building2,
  Briefcase, DollarSign, MessageSquare, Ban,
} from 'lucide-react'
import { API_BASE, getToken } from '@/lib/auth'
import type { ApiBooking } from '@/components/booking/BookingTypes'
import { BookingStatus, bookingStatusLabel } from '@/components/booking/BookingTypes'
import PermissionGuard from '@/components/PermissionGuard'

interface NestedBrand    { id: number; title: string }
interface NestedProperty { id: number; title: string }
interface NestedCurrency { id: number; currency_code: string; currency_name: string }
interface NestedCompany  { id: number; title: string }

interface CancelBooking extends Omit<ApiBooking, 'currency' | 'company'> {
  brand?:     NestedBrand    | null
  sub_brand?: NestedBrand    | null
  property?:  NestedProperty | null
  currency?:  NestedCurrency | null
  company?:   NestedCompany  | null
}

function fmtDate(d?: string | null) {
  if (!d) return '—'
  return new Date(d).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
}

function Row({ label, value }: { label: string; value?: string | number | null }) {
  return (
    <div className="flex gap-3 py-2.5 border-b border-slate-50 last:border-0">
      <span className="w-44 shrink-0 text-[12px] text-slate-400 font-medium">{label}</span>
      <span className="text-[13px] text-slate-700 break-words">{value ?? '—'}</span>
    </div>
  )
}

function Section({ icon: Icon, title, children }: { icon: typeof Hash; title: string; children: React.ReactNode }) {
  return (
    <div className="bg-white rounded-xl border border-slate-200/60 shadow-sm overflow-hidden">
      <div className="flex items-center gap-2.5 px-5 py-3.5 border-b border-slate-100 bg-slate-50/60">
        <Icon size={14} className="text-slate-400" />
        <h3 className="text-[13px] font-semibold text-slate-600">{title}</h3>
      </div>
      <div className="px-5 py-1">{children}</div>
    </div>
  )
}

export default function CancelBookingPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const id = searchParams.get('id')
  const [booking, setBooking] = useState<CancelBooking | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [comment, setComment] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)

  const fetchBooking = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const token = getToken()
      const res = await fetch(`${API_BASE}/api/events/${id}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data?.message ?? 'Failed to load booking.')
        return
      }
      setBooking(data.event ?? data.data ?? data)
    } catch {
      setError('Unable to reach the server.')
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => { fetchBooking() }, [fetchBooking])

  useEffect(() => {
    if (booking?.comment) setComment(booking.comment)
  }, [booking])

  async function handleCancel() {
    setSubmitting(true)
    setSubmitError(null)
    try {
      const token = getToken()
      const res = await fetch(`${API_BASE}/api/events/${id}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ comment }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        setSubmitError(data?.message ?? 'Failed to cancel booking.')
        return
      }
      router.push('/booking')
    } catch {
      setSubmitError('Unable to reach the server.')
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <PermissionGuard permission="booking.delete" redirect={false}>
      <div className="p-6 space-y-4">
        <div className="h-6 w-40 bg-slate-100 rounded animate-pulse" />
        {[1, 2, 3, 4].map(i => (
          <div key={i} className="bg-white rounded-xl border border-slate-200/60 shadow-sm p-5 space-y-3">
            <div className="h-4 w-32 bg-slate-100 rounded animate-pulse" />
            <div className="h-3 w-full bg-slate-100 rounded animate-pulse" />
            <div className="h-3 w-3/4 bg-slate-100 rounded animate-pulse" />
          </div>
        ))}
      </div>
      </PermissionGuard>
    )
  }

  if (error || !booking) {
    return (
      <PermissionGuard permission="booking.delete" redirect={false}>
      <div className="p-6 space-y-4">
        <button
          onClick={() => router.back()}
          className="flex items-center gap-1.5 text-[13px] text-slate-500 hover:text-slate-700 transition-colors"
        >
          <ArrowLeft size={14} /> Back
        </button>
        <div className="flex items-center gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3">
          <AlertCircle size={15} className="text-red-500 shrink-0" />
          <p className="text-[13px] text-red-700">{error ?? 'Booking not found.'}</p>
          <button onClick={fetchBooking} className="text-[12px] font-semibold text-red-700 underline underline-offset-2 hover:text-red-800">
            Retry
          </button>
        </div>
      </div>
      </PermissionGuard>
    )
  }

  const brandName = booking.brand?.title ?? (booking.brand_id ? `Brand #${booking.brand_id}` : null)
  const subBrandName = booking.sub_brand?.title ?? (booking.sub_brand_id ? `Sub-brand #${booking.sub_brand_id}` : null)
  const propertyName = booking.property?.title ?? booking.property_name ?? (booking.property_id ? `Property #${booking.property_id}` : null)
  const companyName = booking.company?.title ?? booking.company_name ?? null
  const currencyLabel = booking.currency
    ? `${booking.currency.currency_code} — ${booking.currency.currency_name}`
    : (booking.currency_id ? `Currency #${booking.currency_id}` : null)
  const bookingDate = booking.booking_date ?? booking.created_at ?? null
  const programName = booking.program_name ?? booking.title ?? null
  const addressParts = [booking.address_1, booking.address_2, booking.city, booking.state, booking.zip_code].filter(Boolean)
  const addressDisplay = addressParts.length > 0 ? addressParts.join(', ') : null

  const isCancelled = booking.status === BookingStatus.CANCELLED

  return (
    <PermissionGuard permission="booking.delete" redirect={false}>
    <div className="p-6 space-y-5">
      {/* Header */}
      <div className="flex items-center gap-3">
        <button
          onClick={() => router.back()}
          className="flex items-center justify-center w-8 h-8 rounded-lg border border-slate-200 text-slate-500 hover:text-slate-700 hover:bg-slate-50 transition-colors"
        >
          <ArrowLeft size={15} />
        </button>
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">
            {isCancelled ? 'Cancelled Booking' : 'Cancel Booking'}
          </h2>
          <p className="text-[13px] text-slate-500 mt-0.5">
            {isCancelled ? 'This booking has been cancelled' : 'Review booking details before cancelling'}
          </p>
        </div>
      </div>

      {/* Already cancelled banner */}
      {isCancelled && (
        <div className="flex items-center gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3">
          <Ban size={15} className="text-red-500 shrink-0" />
          <p className="text-[13px] text-red-700 font-medium">This booking was cancelled. The cancellation reason is shown below.</p>
        </div>
      )}

      {/* Booking ID & Date */}
      <Section icon={Hash} title="Booking ID &amp; Date">
        <Row label="Booking ID" value={`#${booking.id}`} />
        <Row label="Booking Date" value={fmtDate(bookingDate)} />
        <Row label="Created At" value={fmtDate(booking.created_at)} />
      </Section>

      {/* Brand Details */}
      <Section icon={Building2} title="Brand Details">
        <Row label="Brand" value={brandName} />
        <Row label="Sub-brand" value={subBrandName} />
        <Row label="Property" value={propertyName} />
        <Row label="Address" value={addressDisplay ?? 'No address on file'} />
      </Section>

      {/* Booking Details */}
      <Section icon={Briefcase} title="Booking Details">
        <Row label="Program Name" value={programName} />
        <Row label="Program Term" value={booking.program_term} />
        <Row label="Company" value={companyName} />
        <Row label="Start Date" value={fmtDate(booking.program_start_date ?? booking.start_date)} />
        <Row label="End Date" value={fmtDate(booking.program_end_date ?? booking.end_date)} />
        <Row label="Sales Contact" value={booking.sales_contact} />
        <Row label="Sales Phone" value={booking.sales_phone} />
        <Row label="Sales Email" value={booking.sales_email} />
        <Row label="Accountant Contact" value={booking.accountant_contact} />
        <Row label="Accountant Email" value={booking.accountant_email} />
        <Row label="Status" value={bookingStatusLabel(booking.status)} />
      </Section>

      {/* Revenue Details */}
      <Section icon={DollarSign} title="Revenue Details">
        <Row label="Currency" value={currencyLabel} />
        <Row label="Commission %" value={booking.percent_fee == null ? null : `${booking.percent_fee}%`} />
        {booking.booking_items && booking.booking_items.length > 0 && (
          <div className="py-2.5">
            <p className="text-[12px] text-slate-400 font-medium mb-2">Booking Items</p>
            <div className="rounded-lg border border-slate-100 overflow-hidden">
              <table className="w-full text-[12px]">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-100">
                    <th className="px-3 py-2 text-left text-slate-500 font-semibold">Item</th>
                    <th className="px-3 py-2 text-right text-slate-500 font-semibold">Qty</th>
                    <th className="px-3 py-2 text-right text-slate-500 font-semibold">Contracted Rate</th>
                    <th className="px-3 py-2 text-right text-slate-500 font-semibold">Comm. Rate</th>
                  </tr>
                </thead>
                <tbody>
                  {booking.booking_items.map((item, i) => (
                    <tr key={i} className="border-b border-slate-50 last:border-0">
                      <td className="px-3 py-2 text-slate-700">{item.book_item || '—'}</td>
                      <td className="px-3 py-2 text-right text-slate-600">{item.quantity}</td>
                      <td className="px-3 py-2 text-right text-slate-600">{item.contracted_rate}</td>
                      <td className="px-3 py-2 text-right text-slate-600">{item.commissionable_rate}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Section>

      {/* Cancel Comment */}
      <div className="bg-white rounded-xl border border-red-200 shadow-sm overflow-hidden">
        <div className="flex items-center gap-2.5 px-5 py-3.5 border-b border-red-100 bg-red-50/60">
          <MessageSquare size={14} className="text-red-400" />
          <h3 className="text-[13px] font-semibold text-red-600">Cancellation Reason</h3>
        </div>
        <div className="px-5 py-4 space-y-3">
          <textarea
            data-testid="booking-cancel-comment"
            value={comment}
            onChange={e => !isCancelled && setComment(e.target.value)}
            readOnly={isCancelled}
            placeholder={isCancelled ? 'No cancellation reason provided.' : 'Provide a reason for cancelling this booking…'}
            rows={4}
            maxLength={1000}
            className={`w-full px-3.5 py-2.5 text-[13px] text-slate-700 border border-slate-200 rounded-lg placeholder-slate-400 resize-none focus:outline-none transition-all ${
              isCancelled
                ? 'bg-slate-100 cursor-default text-slate-500'
                : 'bg-slate-50 focus:ring-2 focus:ring-red-100 focus:border-red-300'
            }`}
          />

          {submitError && (
            <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5">
              <AlertCircle size={13} className="text-red-500 mt-0.5 shrink-0" />
              <p data-testid="booking-cancel-error" className="text-[12px] text-red-700">{submitError}</p>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-1">
            <button
              data-testid="booking-cancel-back"
              onClick={() => router.back()}
              disabled={submitting}
              className="h-9 px-5 text-[13px] font-medium text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50 transition-all disabled:opacity-60"
            >
              Go Back
            </button>
            {!isCancelled && (
              <button
                data-testid="booking-cancel-confirm"
                onClick={handleCancel}
                disabled={submitting}
                className="h-9 px-5 flex items-center gap-2 text-[13px] font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-all disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {submitting && (
                  <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                )}
                Confirm Cancel
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
    </PermissionGuard>
  )
}
