'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { ArrowLeft, AlertCircle } from 'lucide-react'
import BrandPropertyForm from '@/components/brand-properties/BrandPropertyForm'
import type { ApiBrandProperty } from '@/components/brand-properties/BrandPropertyTypes'
import { API_BASE, getToken } from '@/lib/auth'
import PermissionGuard from '@/components/PermissionGuard'

export default function EditBrandPropertyPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const id = searchParams.get('id')
  const [property, setProperty] = useState<ApiBrandProperty | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchProperty = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const token = getToken()
      const res = await fetch(`${API_BASE}/api/brand-properties/${id}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data?.message ?? 'Failed to load brand property.')
        return
      }
      setProperty(data.brand_property ?? data.brandProperty ?? data.property ?? data.data ?? data)
    } catch {
      setError('Unable to reach the server.')
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => { fetchProperty() }, [fetchProperty])

  function handleSuccess(_saved: ApiBrandProperty) {
    router.push('/brand-properties')
  }

  return (
    <PermissionGuard permission="brand-properties.edit" redirect={false}>
    <div className="p-6">
      <div>
        <button
          onClick={() => router.push('/brand-properties')}
          className="flex items-center gap-1.5 text-[13px] text-slate-500 hover:text-brand-navy transition-colors mb-5"
        >
          <ArrowLeft size={14} />
          Back to Brand Properties
        </button>

        <div className="mb-6">
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">Edit Brand Property</h2>
          {property && (
            <p className="text-[13px] text-slate-500 mt-0.5">Editing {property.title}</p>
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
                  onClick={fetchProperty}
                  className="text-[12px] font-semibold text-red-700 underline underline-offset-2 mt-1 hover:text-red-800"
                >
                  Retry
                </button>
              </div>
            </div>
          ) : property ? (
            <BrandPropertyForm
              property={property}
              onSuccess={handleSuccess}
              onCancel={() => router.push('/brand-properties')}
            />
          ) : null}
        </div>
      </div>
    </div>
    </PermissionGuard>
  )
}
