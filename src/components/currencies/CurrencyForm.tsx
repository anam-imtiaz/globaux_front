'use client'

import { useState } from 'react'
import { Coins, Hash, Percent, AlertCircle } from 'lucide-react'
import { API_BASE, getToken } from '@/lib/auth'
import type { ApiCurrency } from './CurrencyTypes'

interface Props {
  currency?: ApiCurrency | null
  onSuccess: (currency: ApiCurrency) => void
  onCancel: () => void
}

const inputCls = 'w-full pl-8 pr-3 h-9 text-[13px] border border-slate-200 rounded-lg bg-slate-50/50 focus:bg-white focus:border-blue-300 focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all'
const labelCls = 'block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5'

export default function CurrencyForm({ currency, onSuccess, onCancel }: Props) {
  const isEdit = currency != null

  const [name, setName] = useState(currency?.name ?? '')
  const [currencyCode, setCurrencyCode] = useState(currency?.currency_code ?? '')
  const [rate, setRate] = useState<string>(currency?.rate == null ? '1' : String(currency.rate))

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)

    const rateNum = Number(rate)
    if (rate === '' || Number.isNaN(rateNum) || rateNum <= 0) {
      setError('Exchange rate must be a positive number.')
      return
    }

    setLoading(true)
    const body = {
      name,
      currency_code: currencyCode.toUpperCase(),
      rate: rateNum,
    }

    try {
      const token = getToken()
      const url = isEdit ? `${API_BASE}/api/currencies/${currency!.id}` : `${API_BASE}/api/currencies`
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
        setError(data?.message ?? `Failed to ${isEdit ? 'update' : 'create'} currency.`)
        return
      }
      onSuccess(data.currency ?? data)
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
          <p data-testid="currency-error" className="text-[13px] text-red-700 leading-snug">{error}</p>
        </div>
      )}

      <div>
        <label className={labelCls}>Name <span className="text-red-400">*</span></label>
        <div className="relative">
          <Coins size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            data-testid="currency-name"
            required
            type="text"
            maxLength={100}
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder="US Dollar"
            className={inputCls}
          />
        </div>
      </div>

      <div>
        <label className={labelCls}>Currency Code <span className="text-red-400">*</span></label>
        <div className="relative">
          <Hash size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            data-testid="currency-currency_code"
            required
            type="text"
            maxLength={10}
            value={currencyCode}
            onChange={e => setCurrencyCode(e.target.value.toUpperCase())}
            placeholder="USD"
            className={inputCls}
          />
        </div>
      </div>

      <div>
        <label className={labelCls}>Exchange Rate <span className="text-red-400">*</span></label>
        <div className="relative">
          <Percent size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            data-testid="currency-rate"
            required
            type="number"
            step="0.0001"
            min="0"
            value={rate}
            onChange={e => setRate(e.target.value)}
            placeholder="1"
            className={inputCls}
          />
        </div>
      </div>

      <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
        <button
          type="button"
          data-testid="currency-cancel"
          onClick={onCancel}
          disabled={loading}
          className="px-5 h-10 text-[13px] font-medium text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-100 transition-all disabled:opacity-60"
        >
          Cancel
        </button>
        <button
          type="submit"
          data-testid="currency-submit"
          disabled={loading}
          className="flex items-center gap-2 px-6 h-10 bg-blue-600 hover:bg-blue-700 text-white text-[13px] font-semibold rounded-lg shadow-sm shadow-blue-200 transition-all disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {loading && (
            <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          )}
          {isEdit ? 'Save Changes' : 'Add Currency'}
        </button>
      </div>
    </form>
  )
}
