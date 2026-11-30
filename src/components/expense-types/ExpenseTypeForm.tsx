'use client'

import { useState } from 'react'
import { TrendingUp, AlertCircle, Save } from 'lucide-react'
import clsx from 'clsx'
import { API_BASE, getToken } from '@/lib/auth'
import type { ApiExpenseType } from './ExpenseTypeTypes'

interface Props {
  expenseType?: ApiExpenseType
  onSuccess: (saved: ApiExpenseType) => void
  onCancel: () => void
}

export default function ExpenseTypeForm({ expenseType, onSuccess, onCancel }: Props) {
  const isEdit = expenseType !== undefined

  const [title, setTitle] = useState(expenseType?.title ?? '')
  const [status, setStatus] = useState<boolean>(expenseType?.status ?? true)
  const [isNight, setIsNight] = useState<boolean>(expenseType?.is_night ?? false)
  const [isMeeting, setIsMeeting] = useState<boolean>(expenseType?.is_meeting ?? false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const inputCls = 'w-full pl-8 pr-3 h-10 text-[13px] border border-slate-200 rounded-lg bg-slate-50/50 focus:bg-white focus:border-blue-300 focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all'
  const labelCls = 'block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5'
  const toggleBtnCls = (active: boolean, activeYes: boolean) => clsx(
    'flex-1 h-10 rounded-lg text-[13px] font-medium border transition-all',
    active
      ? activeYes
        ? 'bg-emerald-600 border-emerald-600 text-white'
        : 'bg-slate-500 border-slate-500 text-white'
      : 'bg-white border-slate-200 text-slate-500 hover:border-slate-300 hover:text-slate-700'
  )

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)

    // NOTE: the API wire format uses `night`/`meeting`, not `is_night`/`is_meeting`.
    const body = { title, status, night: isNight, meeting: isMeeting }

    try {
      const token = getToken()
      const url = isEdit
        ? `${API_BASE}/api/revenue-types/${expenseType!.id}`
        : `${API_BASE}/api/revenue-types`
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
        setError(data?.message ?? `Failed to ${isEdit ? 'update' : 'create'} expense type.`)
        return
      }
      onSuccess(data.revenue_type ?? data.revenueType ?? data)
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
          <p data-testid="expense-type-error" className="text-[13px] text-red-700 leading-snug">{error}</p>
        </div>
      )}

      {/* Title */}
      <div>
        <label className={labelCls}>Title <span className="text-red-400">*</span></label>
        <div className="relative">
          <TrendingUp size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            data-testid="expense-type-title"
            required
            type="text"
            maxLength={100}
            value={title}
            onChange={e => setTitle(e.target.value)}
            placeholder="e.g. Service Expense"
            className={inputCls}
          />
        </div>
      </div>

      {/* Is Night */}
      <div>
        <label className={labelCls}>Is Night</label>
        <div className="flex gap-3">
          <button
            type="button"
            data-testid="expense-type-night-yes"
            onClick={() => setIsNight(true)}
            className={toggleBtnCls(isNight, true)}
          >
            Yes
          </button>
          <button
            type="button"
            data-testid="expense-type-night-no"
            onClick={() => setIsNight(false)}
            className={toggleBtnCls(!isNight, false)}
          >
            No
          </button>
        </div>
      </div>

      {/* Is Meeting */}
      <div>
        <label className={labelCls}>Is Meeting</label>
        <div className="flex gap-3">
          <button
            type="button"
            data-testid="expense-type-meeting-yes"
            onClick={() => setIsMeeting(true)}
            className={toggleBtnCls(isMeeting, true)}
          >
            Yes
          </button>
          <button
            type="button"
            data-testid="expense-type-meeting-no"
            onClick={() => setIsMeeting(false)}
            className={toggleBtnCls(!isMeeting, false)}
          >
            No
          </button>
        </div>
      </div>

      {/* Status */}
      <div>
        <label className={labelCls}>Status</label>
        <div className="flex gap-3">
          <button
            type="button"
            data-testid="expense-type-status-active"
            onClick={() => setStatus(true)}
            className={toggleBtnCls(status, true)}
          >
            Active
          </button>
          <button
            type="button"
            data-testid="expense-type-status-inactive"
            onClick={() => setStatus(false)}
            className={toggleBtnCls(!status, false)}
          >
            Inactive
          </button>
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
        <button
          type="button"
          data-testid="expense-type-cancel"
          onClick={onCancel}
          disabled={loading}
          className="px-5 h-10 text-[13px] font-medium text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-100 transition-all disabled:opacity-60"
        >
          Cancel
        </button>
        <button
          type="submit"
          data-testid="expense-type-submit"
          disabled={loading}
          className="flex items-center gap-2 px-6 h-10 bg-blue-600 hover:bg-blue-700 text-white text-[13px] font-semibold rounded-lg shadow-sm shadow-blue-200 transition-all disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {loading ? (
            <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          ) : (
            <Save size={14} />
          )}
          {isEdit ? 'Save Changes' : 'Add Expense Type'}
        </button>
      </div>
    </form>
  )
}
