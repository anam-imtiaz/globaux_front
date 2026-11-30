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
  ExternalLink,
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

function toDatetimeLocal(val?: string | null): string {
  if (!val) return ''
  const d = new Date(val)
  if (isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export default function EditMeetingPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const id = searchParams.get('id')
  const meetingId = searchParams.get('meetingId')

  const [accountName, setAccountName] = useState('')
  const [meetingTypes, setMeetingTypes] = useState<MeetingType[]>([])
  const [meetingTypesLoading, setMeetingTypesLoading] = useState(true)

  // Form fields
  const [meetingType, setMeetingType] = useState('')
  const [startDatetime, setStartDatetime] = useState('')
  const [endDatetime, setEndDatetime] = useState('')
  const [notes, setNotes] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [existingDoc, setExistingDoc] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // UI state
  const [loadingData, setLoadingData] = useState(true)
  const [fetchError, setFetchError] = useState<string | null>(null)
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
        return list
      }
    } catch {
      // non-critical
    } finally {
      setMeetingTypesLoading(false)
    }
    return []
  }, [])

  const fetchMeeting = useCallback(async (types: MeetingType[]) => {
    setFetchError(null)
    if (!id || !meetingId) {
      setFetchError('Missing account or meeting id.')
      setLoadingData(false)
      return
    }
    try {
      const token = getToken()
      const headers: HeadersInit = token ? { Authorization: `Bearer ${token}` } : {}

      const [meetingRes, leadRes] = await Promise.all([
        fetch(`${API_BASE}/api/meetings/${meetingId}`, { headers }),
        fetch(`${API_BASE}/api/leads/${id}`, { headers }),
      ])

      if (!meetingRes.ok) {
        const err = await meetingRes.json().catch(() => ({}))
        setFetchError(err?.message ?? `Failed to load meeting (${meetingRes.status}).`)
        return
      }

      const data = await meetingRes.json()
      const m = data?.data ?? data

      // Resolve meeting_type_id
      let typeId = ''
      if (m?.meeting_type_id) {
        typeId = String(m.meeting_type_id)
      } else if (m?.meeting_type && typeof m.meeting_type === 'object' && m.meeting_type?.id) {
        typeId = String(m.meeting_type.id)
      } else if (typeof m?.meeting_type === 'string' && types.length > 0) {
        const match = types.find(t => t.title.toLowerCase() === (m.meeting_type as string).toLowerCase())
        if (match) typeId = String(match.id)
      }
      if (typeId) setMeetingType(typeId)
      else if (types.length > 0) setMeetingType(String(types[0].id))

      setStartDatetime(toDatetimeLocal(m?.start_datetime ?? m?.meeting_date))
      setEndDatetime(toDatetimeLocal(m?.end_datetime))
      setNotes(m?.notes ?? '')

      const docs: { file_url?: string; url?: string; path?: string }[] = m?.documents ?? []
      const docUrl = docs.length > 0
        ? (docs[0].file_url ?? docs[0].url ?? docs[0].path ?? null)
        : (m?.file_url ?? m?.document_url ?? m?.attachment ?? null)
      setExistingDoc(docUrl)

      if (leadRes.ok) {
        const leadData = await leadRes.json()
        const lead = leadData?.data ?? leadData
        setAccountName(lead?.company_title ?? lead?.account_name ?? '')
      }
    } catch (err) {
      setFetchError(err instanceof Error ? err.message : 'Unable to reach the server.')
    } finally {
      setLoadingData(false)
    }
  }, [id, meetingId])

  useEffect(() => {
    fetchMeetingTypes().then(types => fetchMeeting(types))
  }, [fetchMeetingTypes, fetchMeeting])

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    if (!startDatetime) {
      setSaveError('Start date & time is required.')
      return
    }
    setSaving(true)
    setSaveError(null)

    try {
      const token = getToken()
      const authHeader: HeadersInit = token ? { Authorization: `Bearer ${token}` } : {}

      const typeLabel = meetingTypes.find(t => String(t.id) === meetingType)?.title ?? meetingType
      const res = await fetch(`${API_BASE}/api/meetings/${meetingId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...authHeader },
        body: JSON.stringify({
          title: `${typeLabel} — ${accountName || `Account #${id}`}`,
          meeting_type_id: meetingType ? Number(meetingType) : null,
          start_datetime: startDatetime || null,
          end_datetime: endDatetime || null,
          meeting_date: startDatetime ? startDatetime.split('T')[0] : null,
          notes,
        }),
      })

      const data = await res.json()
      if (!res.ok) {
        setSaveError(data?.message ?? 'Failed to update meeting.')
        return
      }

      if (file) {
        const fd = new FormData()
        fd.append('file', file)
        await fetch(`${API_BASE}/api/leads/${id}/meetings/${meetingId}/upload`, {
          method: 'POST',
          headers: authHeader,
          body: fd,
        }).catch(() => {/* non-critical */})
      }

      router.push(accountMeetingsRoute(id ?? ''))
    } catch {
      setSaveError('Unable to reach the server.')
    } finally {
      setSaving(false)
    }
  }

  if (loadingData) {
    return (
      <PermissionGuard permission="view-meeting.create" redirect={false}>
      <div className="p-6">
        <div className="flex items-center gap-3 text-[13px] text-slate-400">
          <span className="w-4 h-4 border-2 border-slate-200 border-t-blue-500 rounded-full animate-spin" />
          Loading meeting…
        </div>
      </div>
      </PermissionGuard>
    )
  }

  if (fetchError) {
    return (
      <PermissionGuard permission="view-meeting.create" redirect={false}>
      <div className="p-6 space-y-5">
        <button
          onClick={() => router.push(accountMeetingsRoute(id ?? ''))}
          className="flex items-center gap-1.5 text-[13px] text-slate-500 hover:text-brand-navy transition-colors"
        >
          <ArrowLeft size={14} />
          Back to Meetings
        </button>
        <div className="flex items-center gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3">
          <AlertCircle size={15} className="text-red-500 shrink-0" />
          <p className="text-[13px] text-red-700 flex-1">{fetchError}</p>
          <button
            onClick={() => { setLoadingData(true); fetchMeetingTypes().then(t => fetchMeeting(t)) }}
            className="text-[12px] font-semibold text-red-700 underline underline-offset-2 hover:text-red-800"
          >
            Retry
          </button>
        </div>
      </div>
      </PermissionGuard>
    )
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
        <h2 className="text-xl font-bold text-slate-900 tracking-tight">Edit Meeting</h2>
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
              ) : existingDoc ? (
                <div className="flex items-center gap-2.5 h-10 px-3 border border-slate-200 rounded-lg bg-slate-50">
                  <Paperclip size={13} className="text-emerald-500 shrink-0" />
                  <a
                    href={existingDoc}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[13px] text-blue-600 hover:underline flex-1 truncate"
                  >
                    {existingDoc.split('/').pop() || 'View attachment'}
                  </a>
                  <ExternalLink size={12} className="text-slate-400 shrink-0" />
                  <label className="ml-1 cursor-pointer p-0.5 rounded hover:bg-slate-200 transition-colors" title="Replace attachment">
                    <Paperclip size={13} className="text-slate-400" />
                    <input
                      data-testid="meeting-file-input"
                      ref={fileInputRef}
                      type="file"
                      className="sr-only"
                      onChange={e => setFile(e.target.files?.[0] ?? null)}
                    />
                  </label>
                </div>
              ) : (
                <label className="flex items-center gap-2 h-10 px-3 border border-dashed border-slate-300 rounded-lg bg-slate-50 cursor-pointer hover:border-blue-300 hover:bg-blue-50/40 transition-all">
                  <Paperclip size={13} className="text-slate-400" />
                  <span className="text-[13px] text-slate-400">Click to attach a file…</span>
                  <input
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
            Update Meeting
          </button>
        </div>
      </form>
    </div>
    </PermissionGuard>
  )
}
