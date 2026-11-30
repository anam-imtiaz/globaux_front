'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { ArrowLeft, AlertCircle, Download, FileText, Copy } from 'lucide-react'
import PickupForm, { type PickupBooking } from '@/components/booking/PickupForm'
import { cloneBooking } from '@/components/booking/BookingTypes'
import { API_BASE, getToken } from '@/lib/auth'
import { isSafeDownloadUrl } from '@/lib/url'
import PermissionGuard from '@/components/PermissionGuard'

export default function PickupPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const id = searchParams.get('id')
  const [booking, setBooking] = useState<PickupBooking | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [downloading, setDownloading] = useState(false)
  const [downloadError, setDownloadError] = useState<string | null>(null)

  const [invoiceLoading, setInvoiceLoading] = useState(false)
  const [invoiceError, setInvoiceError] = useState<string | null>(null)

  const [finalInvoiceLoading, setFinalInvoiceLoading] = useState(false)
  const [finalInvoiceError, setFinalInvoiceError] = useState<string | null>(null)

  const [cloneLoading, setCloneLoading] = useState(false)
  const [cloneError, setCloneError] = useState<string | null>(null)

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

  async function handleDownloadReport() {
    setDownloading(true)
    setDownloadError(null)
    try {
      const token = getToken()
      const res = await fetch(`${API_BASE}/api/events/${id}/download-pickup-report`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        setDownloadError(data?.message ?? 'Failed to download pickup report.')
        return
      }
      // The endpoint saves the report server-side and returns its URL as a JSON string, not the file itself.
      const fileUrl: string = await res.json()
      if (!isSafeDownloadUrl(fileUrl)) {
        setDownloadError('Failed to download pickup report.')
        return
      }
      const fileName = fileUrl.split('/').pop() || `PickupReport_${id}_${Date.now()}.xlsx`
      const a = document.createElement('a')
      a.href = fileUrl
      a.download = fileName
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
    } catch {
      setDownloadError('Unable to reach the server.')
    } finally {
      setDownloading(false)
    }
  }

  async function handleAdvanceInvoice() {
    setInvoiceLoading(true)
    setInvoiceError(null)
    try {
      const token = getToken()
      const res = await fetch(`${API_BASE}/api/events/${id}/advance-invoice`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        setInvoiceError(data?.message ?? 'Failed to generate advance invoice.')
        return
      }
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.target = '_blank'
      a.rel = 'noopener noreferrer'
      a.download = `advanceInvoice_${id}_${Date.now()}.pdf`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      setTimeout(() => URL.revokeObjectURL(url), 30_000)
    } catch {
      setInvoiceError('Unable to reach the server.')
    } finally {
      setInvoiceLoading(false)
    }
  }

  async function handleFinalInvoice() {
    setFinalInvoiceLoading(true)
    setFinalInvoiceError(null)
    try {
      const token = getToken()
      const res = await fetch(`${API_BASE}/api/events/${id}/final-invoice`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        setFinalInvoiceError(data?.message ?? 'Failed to generate final invoice.')
        return
      }
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.target = '_blank'
      a.rel = 'noopener noreferrer'
      a.download = `Invoice_${id}_${Date.now()}.pdf`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      setTimeout(() => URL.revokeObjectURL(url), 30_000)
    } catch {
      setFinalInvoiceError('Unable to reach the server.')
    } finally {
      setFinalInvoiceLoading(false)
    }
  }

  async function handleClone() {
    if (!booking) return
    await cloneBooking(booking, { router, setCloneLoading, setCloneError })
  }

  return (
    <PermissionGuard permission="booking.edit" redirect={false}>
    <div className="p-6">
      <button
        onClick={() => router.push('/booking')}
        className="flex items-center gap-1.5 text-[13px] text-slate-500 hover:text-brand-navy transition-colors mb-5"
      >
        <ArrowLeft size={14} />
        Back to Booking
      </button>

      <div className="flex items-start justify-between mb-6">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">Pickup</h2>
          {booking && (
            <p className="text-[13px] text-slate-500 mt-0.5">
              Booking #{booking.id} — {booking.program_name ?? booking.title}
            </p>
          )}
        </div>

        {booking && (
          <div className="flex flex-col items-end gap-1.5">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleClone}
                disabled={cloneLoading}
                title="Clone this booking into a new booking"
                className="flex items-center gap-2 px-4 h-9 text-[13px] font-semibold rounded-lg border transition-all disabled:cursor-not-allowed
                  enabled:bg-violet-600 enabled:border-violet-600 enabled:text-white enabled:hover:bg-violet-700 enabled:shadow-sm enabled:shadow-violet-200
                  disabled:bg-slate-50 disabled:border-slate-200 disabled:text-slate-400"
              >
                {cloneLoading
                  ? <span className="w-4 h-4 border-2 border-current/30 border-t-current rounded-full animate-spin" />
                  : <Copy size={14} />}
                Clone
              </button>
              <button
                type="button"
                onClick={handleAdvanceInvoice}
                disabled={invoiceLoading}
                title="Download advance invoice PDF"
                className="flex items-center gap-2 px-4 h-9 text-[13px] font-semibold rounded-lg border transition-all disabled:cursor-not-allowed
                  enabled:bg-emerald-600 enabled:border-emerald-600 enabled:text-white enabled:hover:bg-emerald-700 enabled:shadow-sm enabled:shadow-emerald-200
                  disabled:bg-slate-50 disabled:border-slate-200 disabled:text-slate-400"
              >
                {invoiceLoading
                  ? <span className="w-4 h-4 border-2 border-current/30 border-t-current rounded-full animate-spin" />
                  : <FileText size={14} />}
                Advance Invoice
              </button>
              <button
                type="button"
                onClick={handleFinalInvoice}
                disabled={finalInvoiceLoading}
                title="Download final invoice PDF"
                className="flex items-center gap-2 px-4 h-9 text-[13px] font-semibold rounded-lg border transition-all disabled:cursor-not-allowed
                  enabled:bg-blue-600 enabled:border-blue-600 enabled:text-white enabled:hover:bg-blue-700 enabled:shadow-sm enabled:shadow-blue-200
                  disabled:bg-slate-50 disabled:border-slate-200 disabled:text-slate-400"
              >
                {finalInvoiceLoading
                  ? <span className="w-4 h-4 border-2 border-current/30 border-t-current rounded-full animate-spin" />
                  : <FileText size={14} />}
                Final Invoice
              </button>
              <button
                type="button"
                onClick={handleDownloadReport}
                disabled={downloading}
                title="Download pickup report PDF"
                className="flex items-center gap-2 px-4 h-9 text-[13px] font-semibold rounded-lg border transition-all disabled:cursor-not-allowed
                  enabled:bg-slate-700 enabled:border-slate-700 enabled:text-white enabled:hover:bg-slate-800 enabled:shadow-sm
                  disabled:bg-slate-50 disabled:border-slate-200 disabled:text-slate-400"
              >
                {downloading
                  ? <span className="w-4 h-4 border-2 border-current/30 border-t-current rounded-full animate-spin" />
                  : <Download size={14} />}
                Pickup Report
              </button>
            </div>
            {cloneError && (
              <p className="text-[12px] text-red-600 text-right max-w-xs">{cloneError}</p>
            )}
            {invoiceError && (
              <p className="text-[12px] text-red-600 text-right max-w-xs">{invoiceError}</p>
            )}
            {finalInvoiceError && (
              <p className="text-[12px] text-red-600 text-right max-w-xs">{finalInvoiceError}</p>
            )}
            {downloadError && (
              <p className="text-[12px] text-red-600 text-right max-w-xs">{downloadError}</p>
            )}
          </div>
        )}
      </div>

      <div className="bg-white rounded-xl border border-slate-200/60 shadow-sm p-6">
        {loading ? (
          <div className="space-y-5">
            <div className="h-10 bg-slate-100 rounded-lg animate-pulse" />
            <div className="h-10 bg-slate-100 rounded-lg animate-pulse" />
            <div className="h-10 bg-slate-100 rounded-lg animate-pulse" />
          </div>
        ) : error ? (
          <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3">
            <AlertCircle size={14} className="text-red-500 mt-0.5 shrink-0" />
            <div className="flex-1">
              <p className="text-[13px] text-red-700">{error}</p>
              <button
                onClick={fetchBooking}
                className="text-[12px] font-semibold text-red-700 underline underline-offset-2 mt-1 hover:text-red-800"
              >
                Retry
              </button>
            </div>
          </div>
        ) : booking ? (
          <PickupForm
            booking={booking}
            onSuccess={() => router.push('/booking')}
            onCancel={() => router.push('/booking')}
          />
        ) : null}
      </div>
    </div>
    </PermissionGuard>
  )
}
