'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { ArrowLeft, AlertCircle } from 'lucide-react'
import CountryForm from '@/components/countries/CountryForm'
import type { ApiCountry } from '@/components/countries/CountryTypes'
import { API_BASE, getToken } from '@/lib/auth'
import PermissionGuard from '@/components/PermissionGuard'

export default function EditCountryPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const id = searchParams.get('id')
  const [country, setCountry] = useState<ApiCountry | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchCountry = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const token = getToken()
      const res = await fetch(`${API_BASE}/api/countries/${id}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data?.message ?? 'Failed to load country.')
        return
      }
      setCountry(data.country ?? data.data ?? data)
    } catch {
      setError('Unable to reach the server.')
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => { fetchCountry() }, [fetchCountry])

  function handleSuccess(_saved: ApiCountry) {
    router.push('/countries')
  }

  return (
    <PermissionGuard permission="country.edit" redirect={false}>
    <div className="p-6">
      <div>
        {/* Back */}
        <button
          onClick={() => router.push('/countries')}
          className="flex items-center gap-1.5 text-[13px] text-slate-500 hover:text-brand-navy transition-colors mb-5"
        >
          <ArrowLeft size={14} />
          Back to Countries
        </button>

        {/* Header */}
        <div className="mb-6">
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">Edit Country</h2>
          {country && (
            <p className="text-[13px] text-slate-500 mt-0.5">Editing {country.country_name}</p>
          )}
        </div>

        {/* Content card */}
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
                  onClick={fetchCountry}
                  className="text-[12px] font-semibold text-red-700 underline underline-offset-2 mt-1 hover:text-red-800"
                >
                  Retry
                </button>
              </div>
            </div>
          ) : country ? (
            <CountryForm
              country={country}
              onSuccess={handleSuccess}
              onCancel={() => router.push('/countries')}
            />
          ) : null}
        </div>
      </div>
    </div>
    </PermissionGuard>
  )
}
