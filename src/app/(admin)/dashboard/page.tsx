'use client'

import { useCallback, useEffect, useState } from 'react'
import { RefreshCw, AlertCircle } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { API_BASE, getToken } from '@/lib/auth'
import StatsCards from '@/components/dashboard/StatsCards'
import PlacementsChart from '@/components/dashboard/PlacementsChart'
import DepartmentChart from '@/components/dashboard/DepartmentChart'
import RevenueChart from '@/components/dashboard/RevenueChart'
import AssociateDashboard from '@/components/dashboard/AssociateDashboard'
import type { ApiBooking } from '@/components/booking/BookingTypes'
import type { ApiLead } from '@/components/accounts/AccountTypes'

export interface DashboardStats {
  total_bookings?: number
  scheduled_bookings?: number
  consumed_bookings?: number
  active_accounts?: number
  total_accounts?: number
}

export default function DashboardPage() {
  const { user, isAssociate } = useAuth()

  const [bookings, setBookings] = useState<ApiBooking[]>([])
  const [leads, setLeads] = useState<ApiLead[]>([])
  const [stats, setStats] = useState<DashboardStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [updatedLabel, setUpdatedLabel] = useState('just now')
  const [revenueRefreshKey, setRevenueRefreshKey] = useState(0)

  const loadData = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const token = getToken()
      const headers: HeadersInit = token ? { Authorization: `Bearer ${token}` } : {}
      const [eRes, lRes, sRes] = await Promise.all([
        fetch(`${API_BASE}/api/events?per_page=5000`, { headers }),
        fetch(`${API_BASE}/api/leads?per_page=1000`, { headers }),
        fetch(`${API_BASE}/api/dashboard/stats`, { headers }),
      ])
      const [eData, lData, sData] = await Promise.all([eRes.json(), lRes.json(), sRes.json()])
      setBookings(Array.isArray(eData) ? eData : (eData.events ?? eData.data ?? []))
      setLeads(Array.isArray(lData) ? lData : (lData.data ?? lData.leads ?? []))
      setStats(sRes.ok ? (sData.data ?? sData) : null)
      setUpdatedLabel('just now')
      setRevenueRefreshKey((k) => k + 1)
    } catch {
      setError('Unable to reach the server. Please try refreshing.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (isAssociate) return
    loadData()
  }, [isAssociate, loadData])

  if (isAssociate) {
    return <AssociateDashboard />
  }

  const firstName = (user?.first_name as string | undefined)
    ?? (user?.name as string | undefined)?.split(' ')[0]
    ?? 'Admin'
  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
  const today = new Date().toLocaleDateString('en-US', {
    weekday: 'long', month: 'long', day: 'numeric', year: 'numeric',
  })

  return (
    <div className="p-6 space-y-5">
      {/* Welcome bar */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-brand-navy tracking-tight">
            {greeting}, {firstName} 👋
          </h2>
          <p className="text-[13px] text-slate-400 mt-0.5">
            {today} · Updated {updatedLabel}
          </p>
        </div>
        <button
          onClick={loadData}
          disabled={loading}
          className="w-9 h-9 flex items-center justify-center rounded-lg
            text-slate-400 hover:text-brand-navy hover:bg-brand-navy/[0.07]
            active:bg-brand-navy/[0.13] active:scale-[0.92]
            disabled:opacity-40 disabled:cursor-not-allowed
            transition-all duration-150
            focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-navy/30"
        >
          <RefreshCw size={15} className={loading ? 'animate-spin' : 'transition-transform hover:rotate-12'} />
        </button>
      </div>

      {/* Fetch error */}
      {error && (
        <div className="flex items-center gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3">
          <AlertCircle size={15} className="text-red-500 shrink-0" />
          <p data-testid="dashboard-fetch-error" className="text-[13px] text-red-700 flex-1">{error}</p>
          <button
            data-testid="dashboard-fetch-retry"
            onClick={loadData}
            className="text-[12px] font-semibold text-red-700 underline underline-offset-2 hover:text-red-800"
          >
            Retry
          </button>
        </div>
      )}

      <StatsCards bookings={bookings} leads={leads} loading={loading} stats={stats} />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2">
          <PlacementsChart />
        </div>
        <DepartmentChart bookings={bookings} loading={loading} refreshKey={revenueRefreshKey} />
      </div>

      <RevenueChart refreshKey={revenueRefreshKey} />
    </div>
  )
}
