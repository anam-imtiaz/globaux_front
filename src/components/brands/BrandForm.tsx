'use client'

import { useCallback, useEffect, useState } from 'react'
import { Type, GitBranch, AlertCircle, Save } from 'lucide-react'
import clsx from 'clsx'
import { API_BASE, getToken } from '@/lib/auth'
import type { ApiBrand } from './BrandTypes'

interface Props {
  brand?: ApiBrand
  onSuccess: (saved: ApiBrand) => void
  onCancel: () => void
}

export default function BrandForm({ brand, onSuccess, onCancel }: Props) {
  const isEdit = brand !== undefined

  const [title, setTitle] = useState(brand?.title ?? '')
  const [parentId, setParentId] = useState<string>(brand?.parent_id?.toString() ?? '')
  const [status, setStatus] = useState<boolean>(brand?.status ?? true)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [allBrands, setAllBrands] = useState<ApiBrand[]>([])
  const [brandsLoading, setBrandsLoading] = useState(true)

  const fetchBrands = useCallback(async () => {
    setBrandsLoading(true)
    try {
      const token = getToken()
      // /api/brands is the paginated table listing (15 per page, sub-brands included);
      // /api/brands/parents returns every top-level brand, sorted by title. When editing,
      // include inactive parents so the brand's current parent still appears.
      const qs = isEdit ? '?include_inactive=1' : ''
      const res = await fetch(`${API_BASE}/api/brands/parents${qs}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      if (!res.ok) return
      const data = await res.json()
      const raw = Array.isArray(data) ? data : (data.brands ?? data.data ?? [])
      const list: ApiBrand[] = Array.isArray(raw) ? raw : []
      setAllBrands(isEdit ? list.filter(b => b.id !== brand.id) : list)
    } catch {
      // parent list is optional — proceed without it
    } finally {
      setBrandsLoading(false)
    }
  }, [isEdit, brand?.id])

  useEffect(() => { fetchBrands() }, [fetchBrands])

  const inputCls = 'w-full pl-8 pr-3 h-10 text-[13px] border border-slate-200 rounded-lg bg-slate-50/50 focus:bg-white focus:border-blue-300 focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all'
  const selectCls = 'w-full pl-8 pr-3 h-10 text-[13px] border border-slate-200 rounded-lg bg-slate-50/50 focus:bg-white focus:border-blue-300 focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all appearance-none'
  const labelCls = 'block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5'

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)

    const body = {
      name: title,
      title,
      parent_id: parentId === '' ? null : Number(parentId),
      status,
    }

    try {
      const token = getToken()
      const url = isEdit ? `${API_BASE}/api/brands/${brand.id}` : `${API_BASE}/api/brands`
      const res = await fetch(url, {
        method: isEdit ? 'PUT' : 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(body),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data?.message ?? `Failed to ${isEdit ? 'update' : 'create'} brand.`)
        return
      }
      onSuccess(data.brand ?? data)
    } catch {
      setError('Unable to reach the server. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {error && (
        <div data-testid="brand-error" className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-3">
          <AlertCircle size={14} className="text-red-500 mt-0.5 shrink-0" />
          <p className="text-[13px] text-red-700 leading-snug">{error}</p>
        </div>
      )}

      {/* Title */}
      <div>
        <label className={labelCls}>Title <span className="text-red-400">*</span></label>
        <div className="relative">
          <Type size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            data-testid="brand-title"
            required
            type="text"
            maxLength={100}
            value={title}
            onChange={e => setTitle(e.target.value)}
            placeholder="Marriott International"
            className={inputCls}
          />
        </div>
      </div>

      {/* Parent */}
      <div>
        <label className={labelCls}>Parent Brand</label>
        <div className="relative">
          <GitBranch size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <select
            data-testid="brand-parent_id"
            value={parentId}
            onChange={e => setParentId(e.target.value)}
            disabled={brandsLoading}
            className={clsx(selectCls, brandsLoading && 'opacity-60 cursor-not-allowed')}
          >
            <option value="">— None (top-level brand) —</option>
            {allBrands.map(b => (
              <option key={b.id} value={b.id}>{b.title ?? b.name}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Status */}
      <div>
        <label className={labelCls}>Status <span className="text-red-400">*</span></label>
        <div className="flex gap-2">
          <button
            type="button"
            data-testid="brand-status-active"
            onClick={() => setStatus(true)}
            className={clsx(
              'flex-1 h-9 rounded-lg text-[12px] font-medium border transition-all capitalize',
              status
                ? 'bg-emerald-600 border-emerald-600 text-white'
                : 'bg-white border-slate-200 text-slate-500 hover:border-slate-300'
            )}
          >
            active
          </button>
          <button
            type="button"
            data-testid="brand-status-inactive"
            onClick={() => setStatus(false)}
            className={clsx(
              'flex-1 h-9 rounded-lg text-[12px] font-medium border transition-all capitalize',
              status
                ? 'bg-white border-slate-200 text-slate-500 hover:border-slate-300'
                : 'bg-slate-500 border-slate-500 text-white'
            )}
          >
            inactive
          </button>
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
        <button
          type="button"
          data-testid="brand-cancel"
          onClick={onCancel}
          disabled={loading}
          className="px-5 h-10 text-[13px] font-medium text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-100 transition-all disabled:opacity-60"
        >
          Cancel
        </button>
        <button
          type="submit"
          data-testid="brand-submit"
          disabled={loading}
          className="flex items-center gap-2 px-6 h-10 bg-blue-600 hover:bg-blue-700 text-white text-[13px] font-semibold rounded-lg shadow-sm shadow-blue-200 transition-all disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {loading ? (
            <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          ) : (
            <Save size={14} />
          )}
          {isEdit ? 'Save Changes' : 'Add Brand'}
        </button>
      </div>
    </form>
  )
}
