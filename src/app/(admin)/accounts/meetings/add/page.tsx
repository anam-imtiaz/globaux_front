'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  ArrowLeft,
  AlertCircle,
  Save,
  CalendarDays,
  FileText,
  Paperclip,
  X,
} from 'lucide-react'
import { API_BASE, getToken } from '@/lib/auth'
import DateTimePicker from '@/components/ui/DateTimePicker'
import PermissionGuard from '@/components/PermissionGuard'
import { accountMeetingsRoute } from '@/lib/routes'

interface MeetingType {
  id: number
  title: string
}

const inputCls =
  'w-full h-10 px-3 text-[13px] border border-slate-200 rounded-lg bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-300 transition-all'

const labelCls =
  'block text-[12px] font-semibold text-slate-600 uppercase tracking-wider mb-1.5'

const sectionCls = 'bg-white rounded-xl border border-slate-200/60 shadow-sm p-5'

export default function AddMeetingPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const id = searchParams.get('id')

  // Account info
  const [accountName, setAccountName] = useState('')

  // Meeting types from API
  const [meetingTypes, setMeetingTypes] = useState<MeetingType[]>([])
  const [meetingTypesLoading, setMeetingTypesLoading] = useState(true)

  // Form fields
  const [meetingType, setMeetingType] = useState('')
  const [startDatetime, setStartDatetime] = useState('')
  const [endDatetime, setEndDatetime] = useState('')
  const [notes, setNotes] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // UI state
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  const fetchMeetingTypes = useCallback(async () => {
    try {
      const token = getToken()
      const res = await fetch(`${API_BASE}/api/lead-meetings/meeting-type-list`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      if (res.ok) {
        const data = await res.json()
        const list: MeetingType[] = Array.isArray(data) ? data : (data.data ?? data.types ?? [])
        setMeetingTypes(list)
        if (list.length > 0) setMeetingType(String(list[0].id))
      }
    } catch {
      // non-critical
    } finally {
      setMeetingTypesLoading(false)
    }
  }, [])

  const fetchAccount = useCallback(async () => {
    if (!id) return
    try {
      const token = getToken()
      const res = await fetch(`${API_BASE}/api/leads/${id}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      if (res.ok) {
        const data = await res.json()
        const lead = data?.data ?? data
        setAccountName(lead?.company_title ?? lead?.account_name ?? '')
      }
    } catch {
      // Non-critical — account name just stays empty
    }
  }, [id])

  useEffect(() => { fetchMeetingTypes() }, [fetchMeetingTypes])
  useEffect(() => { fetchAccount() }, [fetchAccount])

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setSaveError(null)

    if (!id) {
      setSaveError('Missing account id.')
      setSaving(false)
      return
    }

    if (!startDatetime) {
      setSaveError('Start date & time is required.')
      setSaving(false)
      return
    }

    try {
      const token = getToken()
      const authHeader: HeadersInit = token ? { Authorization: `Bearer ${token}` } : {}

      // Create meeting
      const typeLabel = meetingTypes.find(t => String(t.id) === meetingType)?.title ?? meetingType
      const res = await fetch(`${API_BASE}/api/leads/${id}/meetings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeader },
        body: JSON.stringify({
          title: `${typeLabel} — ${accountName || `Account #${id}`}`,
          meeting_type_id: meetingType ? Number(meetingType) : null,
          start_datetime: startDatetime || null,
          end_datetime: endDatetime || null,
          meeting_date: startDatetime ? startDatetime.split('T')[0] : null,
          notes,
          status: 'scheduled',
        }),
      })

      const data = await res.json()
      if (!res.ok) {
        setSaveError(data?.message ?? 'Failed to add meeting.')
        return
      }

      // Upload attachment if provided
      if (file) {
        const meetingId = data?.data?.id ?? data?.id ?? data?.meeting?.id
        if (meetingId) {
          const fd = new FormData()
          fd.append('file', file)
          await fetch(`${API_BASE}/api/leads/${id}/meetings/${meetingId}/upload`, {
            method: 'POST',
            headers: authHeader,
            body: fd,
          })
        }
      }

      router.push(accountMeetingsRoute(id))
    } catch {
      setSaveError('Unable to reach the server.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <PermissionGuard permission="view-meeting.create" redirect={false}>
    <div className="p-6 space-y-5">
      {/* Back */}
      <button
        onClick={() => router.push(accountMeetingsRoute(id ?? ''))}
        className="flex items-center gap-1.5 text-[13px] text-slate-500 hover:text-brand-navy transition-colors"
      >
        <ArrowLeft size={14} />
        Back to Meetings
      </button>

      {/* Page title */}
      <div>
        <h2 className="text-xl font-bold text-slate-900 tracking-tight">Add Meeting</h2>
        {accountName && (
          <p className="text-[13px] text-slate-500 mt-0.5">{accountName}</p>
        )}
      </div>

      <form onSubmit={handleSave} className="space-y-4">

        {/* ── Section 1: Meeting Info ── */}
        <div className={sectionCls}>
          <div className="flex items-center gap-2 mb-4 pb-3 border-b border-slate-100">
            <CalendarDays size={14} className="text-blue-500 shrink-0" />
            <h3 className="text-[13px] font-semibold text-slate-700">Meeting Info</h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Meeting Type */}
            <div>
              <label className={labelCls}>
                Meeting Type <span className="text-red-500">*</span>
              </label>
              <select
                data-testid="meeting-type"
                value={meetingType}
                onChange={e => setMeetingType(e.target.value)}
                required
                disabled={meetingTypesLoading}
                className={inputCls}
              >
                {meetingTypesLoading ? (
                  <option value="">Loading…</option>
                ) : meetingTypes.length === 0 ? (
                  <option value="">No types available</option>
                ) : (
                  meetingTypes.map(t => (
                    <option key={t.id} value={String(t.id)}>{t.title}</option>
                  ))
                )}
              </select>
            </div>

            {/* Account Name — prefilled, read-only */}
            <div>
              <label className={labelCls}>Account Name</label>
              <input
                data-testid="meeting-account_name"
                type="text"
                value={accountName}
                readOnly
                maxLength={150}
                className={`${inputCls} bg-slate-100 text-slate-500 cursor-default`}
                placeholder="Loading…"
              />
            </div>

            {/* Start Date & Time */}
            <div>
              <label className={labelCls}>
                Start Date & Time <span className="text-red-500">*</span>
              </label>
              <DateTimePicker
                value={startDatetime}
                onChange={setStartDatetime}
                placeholder="Select start date & time…"
                testId="meeting-start_datetime"
              />
            </div>

            {/* End Date & Time */}
            <div>
              <label className={labelCls}>End Date & Time</label>
              <DateTimePicker
                value={endDatetime}
                onChange={setEndDatetime}
                min={startDatetime || undefined}
                placeholder="Select end date & time…"
                testId="meeting-end_datetime"
              />
            </div>
          </div>
        </div>

        {/* ── Section 2: Meeting Details ── */}
        <div className={sectionCls}>
          <div className="flex items-center gap-2 mb-4 pb-3 border-b border-slate-100">
            <FileText size={14} className="text-blue-500 shrink-0" />
            <h3 className="text-[13px] font-semibold text-slate-700">Meeting Details</h3>
          </div>

          <div className="space-y-4">
            {/* Notes */}
            <div>
              <label className={labelCls}>Meeting Notes</label>
              <textarea
                data-testid="meeting-notes"
                value={notes}
                onChange={e => setNotes(e.target.value)}
                rows={5}
                maxLength={1000}
                className="w-full px-3 py-2.5 text-[13px] border border-slate-200 rounded-lg bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-300 transition-all resize-none"
                placeholder="Enter agenda, discussion points, or any relevant notes…"
              />
            </div>

            {/* Attachment */}
            <div>
              <label className={labelCls}>Attachment</label>
              {file ? (
                <div className="flex items-center gap-2.5 h-10 px-3 border border-slate-200 rounded-lg bg-slate-50">
                  <Paperclip size={13} className="text-blue-500 shrink-0" />
                  <span className="text-[13px] text-slate-700 flex-1 truncate">{file.name}</span>
                  <button
                    type="button"
                    onClick={() => { setFile(null); if (fileInputRef.current) fileInputRef.current.value = '' }}
                    className="p-0.5 rounded hover:bg-slate-200 transition-colors"
                  >
                    <X size={13} className="text-slate-400" />
                  </button>
                </div>
              ) : (
                <label className="flex items-center gap-2 h-10 px-3 border border-dashed border-slate-300 rounded-lg bg-slate-50 cursor-pointer hover:border-blue-300 hover:bg-blue-50/40 transition-all">
                  <Paperclip size={13} className="text-slate-400" />
                  <span className="text-[13px] text-slate-400">Click to select a file…</span>
                  <input
                    data-testid="meeting-file-input"
                    ref={fileInputRef}
                    type="file"
                    className="sr-only"
                    onChange={e => setFile(e.target.files?.[0] ?? null)}
                  />
                </label>
              )}
            </div>
          </div>
        </div>

        {/* Error */}
        {saveError && (
          <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5">
            <AlertCircle size={13} className="text-red-500 mt-0.5 shrink-0" />
            <p data-testid="meeting-error" className="text-[12px] text-red-700">{saveError}</p>
          </div>
        )}

        {/* Actions */}
        <div className="flex items-center justify-between pt-1">
          <button
            type="button"
            data-testid="meeting-cancel"
            onClick={() => router.push(accountMeetingsRoute(id ?? ''))}
            disabled={saving}
            className="h-9 px-4 text-[13px] font-medium text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50 transition-all disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="submit"
            data-testid="meeting-submit"
            disabled={saving}
            className="flex items-center gap-1.5 h-9 px-5 text-[13px] font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-all disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {saving ? (
              <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : (
              <Save size={14} />
            )}
            Save Meeting
          </button>
        </div>
      </form>
    </div>
    </PermissionGuard>
  )
}
