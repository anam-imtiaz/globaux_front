'use client'

import { useEffect, useRef, useState } from 'react'
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react'
import clsx from 'clsx'

interface Props {
  value: string
  onChange: (v: string) => void
  placeholder?: string
  required?: boolean
  minDate?: string
  maxDate?: string
  /** 'start' resolves a picked month to its 1st day; 'end' resolves it to its last day (capped at maxDate when given). */
  mode: 'start' | 'end'
  testId?: string
}

const MONTHS_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
]

function parseLocal(s: string): Date | null {
  if (!s) return null
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

function toISO(d: Date): string {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-')
}

function monthKey(year: number, month: number): number {
  return year * 12 + month
}

function fmtDisplay(s: string): string {
  const d = parseLocal(s)
  if (!d) return ''
  return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
}

export default function MonthPicker({
  value, onChange, placeholder = 'Select month', required, minDate, maxDate, mode, testId,
}: Props) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  const selected = parseLocal(value)
  const today = new Date(); today.setHours(0, 0, 0, 0)

  const [viewYear, setViewYear] = useState(selected?.getFullYear() ?? today.getFullYear())

  useEffect(() => {
    if (!open) return
    function handle(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', handle)
    return () => document.removeEventListener('mousedown', handle)
  }, [open])

  useEffect(() => {
    if (selected) setViewYear(selected.getFullYear())
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `selected` is a new Date instance every render; depend on the primitive `value` instead to avoid re-running every render
  }, [value])

  // No implicit upper bound: every month (past and future) is selectable unless the
  // caller passes maxDate.
  const min = minDate ? parseLocal(minDate) : null
  const max = maxDate ? parseLocal(maxDate) : null

  function isSelected(month: number) {
    return selected?.getFullYear() === viewYear && selected?.getMonth() === month
  }
  function isCurrent(month: number) {
    return today.getFullYear() === viewYear && today.getMonth() === month
  }
  function isDisabled(month: number) {
    const key = monthKey(viewYear, month)
    if (min && key < monthKey(min.getFullYear(), min.getMonth())) return true
    if (max && key > monthKey(max.getFullYear(), max.getMonth())) return true
    return false
  }

  function selectMonth(month: number, year: number = viewYear) {
    const resolved = mode === 'start'
      ? new Date(year, month, 1)
      : new Date(year, month + 1, 0)
    if (mode === 'end' && max && resolved > max) {
      onChange(toISO(max))
    } else {
      onChange(toISO(resolved))
    }
    setOpen(false)
  }

  return (
    <div ref={ref} className="relative">
      {/* Trigger */}
      <div className="relative">
        <Calendar
          size={13}
          className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none z-10"
        />
        <button
          type="button"
          data-testid={testId}
          onClick={() => setOpen(o => !o)}
          className={clsx(
            'w-full flex items-center pl-9 pr-3 h-10 text-[13px] border rounded-lg bg-white transition-all text-left',
            open
              ? 'border-blue-400 ring-2 ring-blue-100 outline-none'
              : 'border-slate-200 hover:border-slate-300',
            value ? 'text-slate-800' : 'text-slate-300',
          )}
        >
          {value ? fmtDisplay(value) : placeholder}
        </button>
        {/* hidden input keeps native form required validation */}
        {required && (
          <input
            tabIndex={-1}
            required
            value={value}
            onChange={() => {}}
            className="absolute inset-0 opacity-0 pointer-events-none"
          />
        )}
      </div>

      {/* Popover */}
      {open && (
        <div className="absolute z-50 mt-1.5 left-0 bg-white border border-slate-200 rounded-xl shadow-xl p-3 w-64">
          {/* Year navigation */}
          <div className="flex items-center justify-between mb-2">
            <button
              type="button"
              onClick={() => setViewYear(y => y - 1)}
              className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-slate-100 text-slate-500 transition-colors"
            >
              <ChevronLeft size={14} />
            </button>
            <span className="text-[13px] font-semibold text-slate-700">{viewYear}</span>
            <button
              type="button"
              onClick={() => setViewYear(y => y + 1)}
              className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-slate-100 text-slate-500 transition-colors"
            >
              <ChevronRight size={14} />
            </button>
          </div>

          {/* Month grid */}
          <div className="grid grid-cols-3 gap-1">
            {MONTHS_SHORT.map((label, month) => {
              const sel = isSelected(month)
              const cur = isCurrent(month)
              const dis = isDisabled(month)
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => !dis && selectMonth(month)}
                  disabled={dis}
                  className={clsx(
                    'h-9 w-full flex items-center justify-center rounded-lg text-[12px] font-medium transition-colors',
                    sel
                      ? 'bg-blue-600 text-white'
                      : cur
                      ? 'bg-blue-50 text-blue-600 font-semibold'
                      : dis
                      ? 'text-slate-200 cursor-not-allowed'
                      : 'text-slate-700 hover:bg-slate-100',
                  )}
                >
                  {label}
                </button>
              )
            })}
          </div>

          {/* Footer */}
          <div className="mt-2 pt-2 border-t border-slate-100 flex justify-between">
            <button
              type="button"
              data-testid={testId ? `${testId}-current` : undefined}
              onClick={() => { setViewYear(today.getFullYear()); selectMonth(today.getMonth(), today.getFullYear()) }}
              className="text-[11px] font-semibold text-blue-600 hover:text-blue-700 transition-colors"
            >
              This month
            </button>
            {value && (
              <button
                type="button"
                onClick={() => { onChange(''); setOpen(false) }}
                className="text-[11px] font-semibold text-slate-400 hover:text-slate-600 transition-colors"
              >
                Clear
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
