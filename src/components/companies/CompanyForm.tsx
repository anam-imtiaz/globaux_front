'use client'

import { useState } from 'react'
import { Building2, AlertCircle, Save } from 'lucide-react'
import clsx from 'clsx'
import { API_BASE, getToken } from '@/lib/auth'
import { invalidateCache } from '@/lib/fetchCache'
import type { ApiCompany } from './CompanyTypes'

interface Props {
  company?: ApiCompany
  onSuccess: (saved: ApiCompany) => void
  onCancel: () => void
}

export default function CompanyForm({ company, onSuccess, onCancel }: Props) {
  const isEdit = company != null

  const [title, setTitle] = useState(company?.title ?? '')
  const [status, setStatus] = useState<boolean>(company?.status ?? true)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const inputCls = 'w-full pl-8 pr-3 h-10 text-[13px] border border-slate-200 rounded-lg bg-slate-50/50 focus:bg-white focus:border-blue-300 focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all'
  const labelCls = 'block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5'

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)

    const body = { title, status }

    try {
      const token = getToken()
      const url = isEdit ? `${API_BASE}/api/companies/${company!.id}` : `${API_BASE}/api/companies`
      const res = await fetch(url, {
        method: isEdit ? 'PUT' : 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(body),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data?.message ?? `Failed to ${isEdit ? 'update' : 'create'} company.`)
        return
      }
      // The companies list is cached elsewhere (e.g. the Add Booking form's
      // company picker) — invalidate it so those screens refetch fresh data.
      invalidateCache()
      onSuccess(data.company ?? data)
    } catch {
      setError('Unable to reach the server. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {error && (
        <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-3">
          <AlertCircle size={14} className="text-red-500 mt-0.5 shrink-0" />
          <p data-testid="company-error" className="text-[13px] text-red-700 leading-snug">{error}</p>
        </div>
      )}

      {/* Title */}
      <div>
        <label className={labelCls}>Company Name <span className="text-red-400">*</span></label>
        <div className="relative">
          <Building2 size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            data-testid="company-title"
            required
            type="text"
            maxLength={150}
            value={title}
            onChange={e => setTitle(e.target.value)}
            placeholder="Acme Corporation"
            className={inputCls}
          />
        </div>
      </div>

      {/* Status */}
      <div>
        <label className={labelCls}>Status</label>
        <div className="flex gap-3">
          <button
            type="button"
            data-testid="company-status-active"
            onClick={() => setStatus(true)}
            className={clsx(
              'flex-1 h-10 rounded-lg text-[13px] font-medium border transition-all',
              status
                ? 'bg-emerald-600 border-emerald-600 text-white'
                : 'bg-white border-slate-200 text-slate-500 hover:border-slate-300 hover:text-slate-700'
            )}
          >
            Active
          </button>
          <button
            type="button"
            data-testid="company-status-inactive"
            onClick={() => setStatus(false)}
            className={clsx(
              'flex-1 h-10 rounded-lg text-[13px] font-medium border transition-all',
              status
                ? 'bg-white border-slate-200 text-slate-500 hover:border-slate-300 hover:text-slate-700'
                : 'bg-slate-500 border-slate-500 text-white'
            )}
          >
            Inactive
          </button>
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
        <button
          type="button"
          data-testid="company-cancel"
          onClick={onCancel}
          disabled={loading}
          className="px-5 h-10 text-[13px] font-medium text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-100 transition-all disabled:opacity-60"
        >
          Cancel
        </button>
        <button
          type="submit"
          data-testid="company-submit"
          disabled={loading}
          className="flex items-center gap-2 px-6 h-10 bg-blue-600 hover:bg-blue-700 text-white text-[13px] font-semibold rounded-lg shadow-sm shadow-blue-200 transition-all disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {loading ? (
            <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          ) : (
            <Save size={14} />
          )}
          {isEdit ? 'Save Changes' : 'Add Company'}
        </button>
      </div>
    </form>
  )
}
