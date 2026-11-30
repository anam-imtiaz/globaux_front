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
  testId?: string
}

const DAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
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

function fmtDisplay(s: string): string {
  const d = parseLocal(s)
  if (!d) return ''
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

export default function DatePicker({
  value, onChange, placeholder = 'Select date', required, minDate, testId,
}: Props) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  const selected = parseLocal(value)
  const today = new Date(); today.setHours(0, 0, 0, 0)

  const [viewYear, setViewYear] = useState(selected?.getFullYear() ?? today.getFullYear())
  const [viewMonth, setViewMonth] = useState(selected?.getMonth() ?? today.getMonth())

  useEffect(() => {
    if (!open) return
    function handle(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', handle)
    return () => document.removeEventListener('mousedown', handle)
  }, [open])

  useEffect(() => {
    if (selected) { setViewYear(selected.getFullYear()); setViewMonth(selected.getMonth()) }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `selected` is a new Date instance every render; depend on the primitive `value` instead to avoid re-running every render
  }, [value])

  function prevMonth() {
    if (viewMonth === 0) { setViewMonth(11); setViewYear(y => y - 1) }
    else setViewMonth(m => m - 1)
  }
  function nextMonth() {
    if (viewMonth === 11) { setViewMonth(0); setViewYear(y => y + 1) }
    else setViewMonth(m => m + 1)
  }

  const firstDay = new Date(viewYear, viewMonth, 1).getDay()
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate()
  const cells: (number | null)[] = [
    ...Array(firstDay).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ]
  while (cells.length % 7 !== 0) cells.push(null)

  function isSelected(day: number) {
    return selected?.getFullYear() === viewYear &&
      selected?.getMonth() === viewMonth &&
      selected?.getDate() === day
  }
  function isToday(day: number) {
    return today.getFullYear() === viewYear &&
      today.getMonth() === viewMonth &&
      today.getDate() === day
  }
  function isDisabled(day: number) {
    if (!minDate) return false
    const min = parseLocal(minDate)
    return min !== null && new Date(viewYear, viewMonth, day) < min
  }

  function selectDay(day: number) {
    onChange(toISO(new Date(viewYear, viewMonth, day)))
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
          {/* Month navigation */}
          <div className="flex items-center justify-between mb-2">
            <button
              type="button"
              onClick={prevMonth}
              className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-slate-100 text-slate-500 transition-colors"
            >
              <ChevronLeft size={14} />
            </button>
            <span className="text-[13px] font-semibold text-slate-700">
              {MONTHS[viewMonth]} {viewYear}
            </span>
            <button
              type="button"
              onClick={nextMonth}
              className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-slate-100 text-slate-500 transition-colors"
            >
              <ChevronRight size={14} />
            </button>
          </div>

          {/* Weekday headers */}
          <div className="grid grid-cols-7 mb-1">
            {DAYS.map(d => (
              <span key={d} className="text-center text-[10px] font-semibold text-slate-400 py-1">
                {d}
              </span>
            ))}
          </div>

          {/* Day grid */}
          <div className="grid grid-cols-7 gap-y-0.5">
            {cells.map((day, i) => {
              if (day === null) return <span key={`e${i}`} />
              const sel = isSelected(day)
              const tod = isToday(day)
              const dis = isDisabled(day)
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => !dis && selectDay(day)}
                  disabled={dis}
                  className={clsx(
                    'h-8 w-full flex items-center justify-center rounded-lg text-[12px] font-medium transition-colors',
                    sel
                      ? 'bg-blue-600 text-white'
                      : tod
                      ? 'bg-blue-50 text-blue-600 font-semibold'
                      : dis
                      ? 'text-slate-200 cursor-not-allowed'
                      : 'text-slate-700 hover:bg-slate-100',
                  )}
                >
                  {day}
                </button>
              )
            })}
          </div>

          {/* Footer */}
          <div className="mt-2 pt-2 border-t border-slate-100 flex justify-between">
            <button
              type="button"
              data-testid={testId ? `${testId}-today` : undefined}
              onClick={() => { onChange(toISO(today)); setOpen(false) }}
              className="text-[11px] font-semibold text-blue-600 hover:text-blue-700 transition-colors"
            >
              Today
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
