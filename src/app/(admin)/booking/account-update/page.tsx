'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { ArrowLeft, AlertCircle } from 'lucide-react'
import AccountUpdateForm, { type AccountUpdateBooking } from '@/components/booking/AccountUpdateForm'
import { API_BASE, getToken } from '@/lib/auth'
import PermissionGuard from '@/components/PermissionGuard'

export default function AccountUpdatePage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const id = searchParams.get('id')
  const [booking, setBooking] = useState<AccountUpdateBooking | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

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
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">Account Update</h2>
          {booking && (
            <p className="text-[13px] text-slate-500 mt-0.5">
              Booking #{booking.id} — {booking.program_name ?? booking.title}
            </p>
          )}
        </div>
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
          <AccountUpdateForm
            booking={booking}
            onCancel={() => router.push('/booking')}
          />
        ) : null}
      </div>
    </div>
    </PermissionGuard>
  )
}
