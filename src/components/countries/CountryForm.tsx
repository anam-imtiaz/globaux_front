'use client'

import { useState } from 'react'
import { Globe2, Hash, AlertCircle, Save } from 'lucide-react'
import { API_BASE, getToken } from '@/lib/auth'
import type { ApiCountry } from './CountryTypes'

interface Props {
  country?: ApiCountry
  onSuccess: (saved: ApiCountry) => void
  onCancel: () => void
}

const ISO_CODE_REGEX = /^[A-Z]{2,3}$/

export default function CountryForm({ country, onSuccess, onCancel }: Props) {
  const isEdit = country !== undefined

  const [countryName, setCountryName] = useState(country?.country_name ?? '')
  const [isoCode, setIsoCode] = useState(country?.iso_code ?? '')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const inputCls = 'w-full pl-8 pr-3 h-10 text-[13px] border border-slate-200 rounded-lg bg-slate-50/50 focus:bg-white focus:border-blue-300 focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all'
  const labelCls = 'block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5'

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)

    const trimmedName = countryName.trim()
    const normalizedIso = isoCode.trim().toUpperCase()

    if (!trimmedName) {
      setError('Country name is required.')
      return
    }
    if (!ISO_CODE_REGEX.test(normalizedIso)) {
      setError('ISO code must be 2 or 3 letters (e.g. US or USA).')
      return
    }

    setLoading(true)
    const body = { country_name: trimmedName, iso_code: normalizedIso }

    try {
      const token = getToken()
      const url = isEdit ? `${API_BASE}/api/countries/${country.id}` : `${API_BASE}/api/countries`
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
        setError(data?.message ?? `Failed to ${isEdit ? 'update' : 'create'} country.`)
        return
      }
      onSuccess(data.country ?? data)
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
          <p data-testid="country-error" className="text-[13px] text-red-700 leading-snug">{error}</p>
        </div>
      )}

      {/* Country Name */}
      <div>
        <label className={labelCls}>Country Name <span className="text-red-400">*</span></label>
        <div className="relative">
          <Globe2 size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            data-testid="country-country_name"
            required
            type="text"
            value={countryName}
            onChange={e => setCountryName(e.target.value)}
            placeholder="United States"
            maxLength={100}
            className={inputCls}
          />
        </div>
      </div>

      {/* ISO Code */}
      <div>
        <label className={labelCls}>ISO Code <span className="text-red-400">*</span></label>
        <div className="relative">
          <Hash size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            data-testid="country-iso_code"
            required
            type="text"
            value={isoCode}
            onChange={e => setIsoCode(e.target.value.toUpperCase())}
            placeholder="US"
            maxLength={3}
            className={inputCls + ' uppercase'}
          />
        </div>
        <p className="text-[11px] text-slate-400 mt-1">2-letter (ISO 3166-1 alpha-2) or 3-letter (alpha-3) code</p>
      </div>

      {/* Actions */}
      <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
        <button
          type="button"
          data-testid="country-cancel"
          onClick={onCancel}
          disabled={loading}
          className="px-5 h-10 text-[13px] font-medium text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-100 transition-all disabled:opacity-60"
        >
          Cancel
        </button>
        <button
          type="submit"
          data-testid="country-submit"
          disabled={loading}
          className="flex items-center gap-2 px-6 h-10 bg-blue-600 hover:bg-blue-700 text-white text-[13px] font-semibold rounded-lg shadow-sm shadow-blue-200 transition-all disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {loading ? (
            <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          ) : (
            <Save size={14} />
          )}
          {isEdit ? 'Save Changes' : 'Add Country'}
        </button>
      </div>
    </form>
  )
}
