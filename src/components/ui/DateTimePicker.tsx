'use client'

import { useEffect, useRef, useState } from 'react'
import { Calendar, ChevronLeft, ChevronRight, Clock, ChevronUp, ChevronDown } from 'lucide-react'

export interface DateTimePickerProps {
  value: string
  onChange: (value: string) => void
  min?: string
  placeholder?: string
  disabled?: boolean
  testId?: string
}

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]
const DAY_LABELS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']

function pad(n: number) {
  return String(n).padStart(2, '0')
}

function parse(value: string): Date | null {
  if (!value) return null
  const d = new Date(value)
  return isNaN(d.getTime()) ? null : d
}

function toISO(date: Date, h24: number, m: number) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(h24)}:${pad(m)}`
}

function formatDisplay(value: string) {
  const d = parse(value)
  if (!d) return ''
  return d.toLocaleString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric',
    hour: 'numeric', minute: '2-digit', hour12: true,
  })
}

function toH12(h24: number): { hour: number; ampm: 'AM' | 'PM' } {
  const ampm = h24 >= 12 ? 'PM' : 'AM'
  const hour = h24 % 12 === 0 ? 12 : h24 % 12
  return { hour, ampm }
}

function toH24(hour: number, ampm: 'AM' | 'PM') {
  if (ampm === 'AM') return hour === 12 ? 0 : hour
  return hour === 12 ? 12 : hour + 12
}

export default function DateTimePicker({
  value,
  onChange,
  min,
  placeholder = 'Select date & time…',
  disabled,
  testId,
}: DateTimePickerProps) {
  const initial = parse(value)
  const initTime = initial ? toH12(initial.getHours()) : { hour: 12, ampm: 'AM' as const }

  const [open, setOpen] = useState(false)
  const [viewYear, setViewYear] = useState(() => initial?.getFullYear() ?? new Date().getFullYear())
  const [viewMonth, setViewMonth] = useState(() => initial?.getMonth() ?? new Date().getMonth())
  const [selectedDate, setSelectedDate] = useState<Date | null>(
    () => initial ? new Date(initial.getFullYear(), initial.getMonth(), initial.getDate()) : null
  )
  const [hour, setHour] = useState(initTime.hour)
  const [minute, setMinute] = useState(() => initial?.getMinutes() ?? 0)
  const [ampm, setAmpm] = useState<'AM' | 'PM'>(initTime.ampm)

  const containerRef = useRef<HTMLDivElement>(null)

  // Navigate to selected date's month when popover opens
  useEffect(() => {
    if (!open) return
    const d = parse(value)
    if (d) {
      setViewYear(d.getFullYear())
      setViewMonth(d.getMonth())
    }
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  // Close on outside click
  useEffect(() => {
    function onOutside(e: MouseEvent) {
      if (open && containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', onOutside)
    return () => document.removeEventListener('mousedown', onOutside)
  }, [open])

  function emit(date: Date | null, h: number, m: number, ap: 'AM' | 'PM') {
    if (!date) return
    onChange(toISO(date, toH24(h, ap), m))
  }

  function handleDayClick(date: Date) {
    setSelectedDate(date)
    emit(date, hour, minute, ampm)
  }

  function stepHour(delta: number) {
    const next = ((hour - 1 + delta + 12) % 12) + 1
    setHour(next)
    emit(selectedDate, next, minute, ampm)
  }

  function stepMinute(delta: number) {
    const next = (minute + delta + 60) % 60
    setMinute(next)
    emit(selectedDate, hour, next, ampm)
  }

  function toggleAmpm(ap: 'AM' | 'PM') {
    setAmpm(ap)
    emit(selectedDate, hour, minute, ap)
  }

  function prevMonth() {
    if (viewMonth === 0) { setViewYear(y => y - 1); setViewMonth(11) }
    else setViewMonth(m => m - 1)
  }
  function nextMonth() {
    if (viewMonth === 11) { setViewYear(y => y + 1); setViewMonth(0) }
    else setViewMonth(m => m + 1)
  }

  // Build 6-row calendar grid
  const firstWeekday = new Date(viewYear, viewMonth, 1).getDay()
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate()
  const daysInPrev = new Date(viewYear, viewMonth, 0).getDate()

  const cells: Array<{ date: Date; current: boolean }> = []
  for (let i = firstWeekday - 1; i >= 0; i--) {
    cells.push({ date: new Date(viewYear, viewMonth - 1, daysInPrev - i), current: false })
  }
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({ date: new Date(viewYear, viewMonth, d), current: true })
  }
  for (let d = 1; cells.length < 42; d++) {
    cells.push({ date: new Date(viewYear, viewMonth + 1, d), current: false })
  }

  const today = new Date(); today.setHours(0, 0, 0, 0)

  function isSameDay(a: Date, b: Date) {
    return a.getFullYear() === b.getFullYear() &&
      a.getMonth() === b.getMonth() &&
      a.getDate() === b.getDate()
  }

  function isDayDisabled(date: Date) {
    if (!min) return false
    const minParsed = new Date(min)
    const minDay = new Date(minParsed.getFullYear(), minParsed.getMonth(), minParsed.getDate())
    const d = new Date(date); d.setHours(0, 0, 0, 0)
    return d < minDay
  }

  return (
    <div ref={containerRef} className="relative">
      {/* Trigger */}
      <button
        type="button"
        data-testid={testId}
        disabled={disabled}
        onClick={() => !disabled && setOpen(o => !o)}
        className={[
          'w-full h-10 px-3 text-[13px] border rounded-lg bg-slate-50 text-left flex items-center gap-2 transition-all focus:outline-none',
          open
            ? 'border-blue-300 ring-2 ring-blue-100'
            : 'border-slate-200 hover:border-slate-300',
          disabled ? 'opacity-60 cursor-default' : 'cursor-pointer',
        ].join(' ')}
      >
        <Calendar size={13} className="text-slate-400 shrink-0" />
        <span className={value ? 'text-slate-800' : 'text-slate-400'}>
          {value ? formatDisplay(value) : placeholder}
        </span>
      </button>

      {/* Popover */}
      {open && (
        <div className="absolute z-50 mt-1.5 left-0 w-[308px] bg-white rounded-xl border border-slate-200 shadow-2xl overflow-hidden">

          {/* Month navigation */}
          <div className="flex items-center justify-between px-3 py-2.5 border-b border-slate-100">
            <button
              type="button"
              onClick={prevMonth}
              className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-slate-100 transition-colors"
            >
              <ChevronLeft size={14} className="text-slate-500" />
            </button>
            <span className="text-[13px] font-semibold text-slate-700 select-none">
              {MONTHS[viewMonth]} {viewYear}
            </span>
            <button
              type="button"
              onClick={nextMonth}
              className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-slate-100 transition-colors"
            >
              <ChevronRight size={14} className="text-slate-500" />
            </button>
          </div>

          {/* Day-of-week headers */}
          <div className="grid grid-cols-7 px-3 pt-2">
            {DAY_LABELS.map(d => (
              <div key={d} className="h-7 flex items-center justify-center text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                {d}
              </div>
            ))}
          </div>

          {/* Day cells */}
          <div className="grid grid-cols-7 px-3 pb-1">
            {cells.map((cell, i) => {
              const isSelected = selectedDate ? isSameDay(cell.date, selectedDate) : false
              const isToday = isSameDay(cell.date, today)
              const isDisabled = isDayDisabled(cell.date)
              return (
                <button
                  key={i}
                  type="button"
                  data-testid={isToday && cell.current && testId ? `${testId}-today` : undefined}
                  disabled={isDisabled}
                  onClick={() => !isDisabled && handleDayClick(cell.date)}
                  className={[
                    'h-8 w-full text-[12px] rounded-lg transition-colors select-none',
                    isSelected
                      ? 'bg-blue-600 text-white font-semibold'
                      : isToday && cell.current
                      ? 'bg-blue-50 text-blue-600 font-semibold'
                      : cell.current
                      ? isDisabled
                        ? 'text-slate-200 cursor-not-allowed'
                        : 'text-slate-700 hover:bg-slate-100 cursor-pointer'
                      : 'text-slate-300',
                  ].join(' ')}
                >
                  {cell.date.getDate()}
                </button>
              )
            })}
          </div>

          {/* Time picker */}
          <div className="border-t border-slate-100 px-4 py-3">
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1 text-slate-400">
                <Clock size={13} />
                <span className="text-[11px] font-semibold uppercase tracking-wider">Time</span>
              </div>

              <div className="flex items-center gap-1.5 ml-auto">
                {/* Hour */}
                <div className="flex flex-col items-center gap-0.5">
                  <button type="button" onClick={() => stepHour(1)} className="w-7 h-5 flex items-center justify-center rounded hover:bg-slate-100 transition-colors">
                    <ChevronUp size={11} className="text-slate-400" />
                  </button>
                  <div className="w-9 h-8 flex items-center justify-center text-[14px] font-semibold text-slate-800 bg-slate-50 border border-slate-200 rounded-lg">
                    {pad(hour)}
                  </div>
                  <button type="button" onClick={() => stepHour(-1)} className="w-7 h-5 flex items-center justify-center rounded hover:bg-slate-100 transition-colors">
                    <ChevronDown size={11} className="text-slate-400" />
                  </button>
                </div>

                <span className="text-[18px] font-bold text-slate-300 leading-none pb-0.5">:</span>

                {/* Minute */}
                <div className="flex flex-col items-center gap-0.5">
                  <button type="button" onClick={() => stepMinute(5)} className="w-7 h-5 flex items-center justify-center rounded hover:bg-slate-100 transition-colors">
                    <ChevronUp size={11} className="text-slate-400" />
                  </button>
                  <div className="w-9 h-8 flex items-center justify-center text-[14px] font-semibold text-slate-800 bg-slate-50 border border-slate-200 rounded-lg">
                    {pad(minute)}
                  </div>
                  <button type="button" onClick={() => stepMinute(-5)} className="w-7 h-5 flex items-center justify-center rounded hover:bg-slate-100 transition-colors">
                    <ChevronDown size={11} className="text-slate-400" />
                  </button>
                </div>

                {/* AM / PM */}
                <div className="flex flex-col gap-0.5">
                  {(['AM', 'PM'] as const).map(ap => (
                    <button
                      key={ap}
                      type="button"
                      onClick={() => toggleAmpm(ap)}
                      className={[
                        'w-10 h-[18px] text-[10px] font-bold rounded transition-colors',
                        ampm === ap
                          ? 'bg-blue-600 text-white'
                          : 'bg-slate-100 text-slate-500 hover:bg-slate-200',
                      ].join(' ')}
                    >
                      {ap}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Done */}
          <div className="px-4 pb-4">
            <button
              type="button"
              data-testid={testId ? `${testId}-done` : undefined}
              onClick={() => setOpen(false)}
              className="w-full h-8 bg-blue-600 hover:bg-blue-700 text-white text-[12px] font-semibold rounded-lg transition-colors"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
