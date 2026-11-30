'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  ArrowLeft, CalendarDays, AlertCircle, Pencil, Trash2,
  Phone, Video, Mail, MapPin, Monitor, RefreshCw, Coffee, MessageCircle, Users, Globe,
} from 'lucide-react'
import type { ApiMeeting, ApiMeetingType } from '@/components/accounts/AccountTypes'
import { API_BASE, getToken } from '@/lib/auth'
import PermissionGuard from '@/components/PermissionGuard'
import { accountMeetingEditRoute } from '@/lib/routes'

function fmtDate(d?: string | null) {
  if (!d) return '—'
  return new Date(d).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
}

function meetingTypeLabel(meeting: ApiMeeting): string {
  if (!meeting.meeting_type) return '—'
  if (typeof meeting.meeting_type === 'object') return meeting.meeting_type.title ?? '—'
  return meeting.meeting_type
}

function getMeetingTypeIcon(title: string): React.ElementType {
  const t = title.toLowerCase()
  if (t.includes('phone') || t.includes('call')) return Phone
  if (t.includes('video') || t.includes('zoom') || t.includes('teams') || t.includes('meet') || t.includes('skype')) return Video
  if (t.includes('email') || t.includes('mail')) return Mail
  if (t.includes('in-person') || t.includes('in person') || t.includes('visit') || t.includes('onsite') || t.includes('face')) return MapPin
  if (t.includes('demo') || t.includes('presentation') || t.includes('screen')) return Monitor
  if (t.includes('follow')) return RefreshCw
  if (t.includes('coffee') || t.includes('lunch') || t.includes('dinner') || t.includes('breakfast')) return Coffee
  if (t.includes('message') || t.includes('chat') || t.includes('whatsapp') || t.includes('sms') || t.includes('text')) return MessageCircle
  if (t.includes('linkedin') || t.includes('social') || t.includes('network')) return Globe
  if (t.includes('conference') || t.includes('webinar') || t.includes('workshop') || t.includes('team')) return Users
  return CalendarDays
}

export default function ViewMeetingsPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const id = searchParams.get('id')
  const [meetings, setMeetings] = useState<ApiMeeting[]>([])
  const [accountName, setAccountName] = useState('')
  const [loading, setLoading] = useState(true)
  const [fetchError, setFetchError] = useState<string | null>(null)

  // Delete state
  const [deleteTarget, setDeleteTarget] = useState<ApiMeeting | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const fetchData = useCallback(async () => {
    setLoading(true)
    setFetchError(null)
    if (!id) {
      setFetchError('Missing account id.')
      setLoading(false)
      return
    }
    try {
      const token = getToken()
      const headers: HeadersInit = token ? { Authorization: `Bearer ${token}` } : {}

      const [meetingsRes, leadRes] = await Promise.all([
        fetch(`${API_BASE}/api/leads/${id}/meetings`, { headers }),
        fetch(`${API_BASE}/api/leads/${id}`, { headers }),
      ])

      if (!meetingsRes.ok) {
        const err = await meetingsRes.json().catch(() => ({}))
        setFetchError(err?.message ?? 'Failed to load meetings.')
        return
      }

      const meetingsData = await meetingsRes.json()
      const list: ApiMeeting[] = Array.isArray(meetingsData)
        ? meetingsData
        : (meetingsData.meetings ?? meetingsData.data ?? [])
      setMeetings(list)

      if (leadRes.ok) {
        const leadData = await leadRes.json()
        const lead = leadData?.data ?? leadData
        setAccountName(lead?.company_title ?? lead?.account_name ?? '')
      }
    } catch {
      setFetchError('Unable to reach the server.')
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => { fetchData() }, [fetchData])

  async function handleDelete() {
    if (!deleteTarget) return
    setDeleting(true)
    setDeleteError(null)
    try {
      const token = getToken()
      const res = await fetch(`${API_BASE}/api/meetings/${deleteTarget.id}`, {
        method: 'DELETE',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        setDeleteError(err?.message ?? 'Failed to delete meeting.')
        return
      }
      setMeetings(prev => prev.filter(m => m.id !== deleteTarget.id))
      setDeleteTarget(null)
    } catch {
      setDeleteError('Unable to reach the server.')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <PermissionGuard permission="view-meeting.view" redirect={false}>
    <div className="p-6 space-y-5">
      {/* Back */}
      <button
        onClick={() => router.push('/accounts')}
        className="flex items-center gap-1.5 text-[13px] text-slate-500 hover:text-brand-navy transition-colors"
      >
        <ArrowLeft size={14} />
        Back to Accounts
      </button>

      {/* Header */}
      <div>
        <h2 className="text-xl font-bold text-slate-900 tracking-tight">Meetings</h2>
        <p className="text-[13px] text-slate-500 mt-0.5">
          {accountName ? accountName : `Account #${id}`}
        </p>
      </div>

      {/* Fetch error */}
      {fetchError && (
        <div className="flex items-center gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3">
          <AlertCircle size={15} className="text-red-500 shrink-0" />
          <p data-testid="meetings-fetch-error" className="text-[13px] text-red-700 flex-1">{fetchError}</p>
          <button
            data-testid="meetings-fetch-retry"
            onClick={fetchData}
            className="text-[12px] font-semibold text-red-700 underline underline-offset-2 hover:text-red-800"
          >
            Retry
          </button>
        </div>
      )}

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200/60 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60">
                {['Account ID', 'Meeting Type', 'Account', 'Notes', 'Last Updated', 'Action'].map((h, i) => (
                  <th
                    key={h}
                    className={[
                      'px-5 py-3 text-left text-[11px] font-semibold text-slate-400 uppercase tracking-wider whitespace-nowrap',
                      i === 5 ? 'text-right' : '',
                    ].join(' ')}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i} className="border-b border-slate-50">
                    <td className="px-5 py-3.5"><div className="w-12 h-3 bg-slate-100 rounded animate-pulse" /></td>
                    <td className="px-5 py-3.5"><div className="w-24 h-3 bg-slate-100 rounded animate-pulse" /></td>
                    <td className="px-5 py-3.5"><div className="w-36 h-3 bg-slate-100 rounded animate-pulse" /></td>
                    <td className="px-5 py-3.5"><div className="w-48 h-3 bg-slate-100 rounded animate-pulse" /></td>
                    <td className="px-5 py-3.5"><div className="w-24 h-3 bg-slate-100 rounded animate-pulse" /></td>
                    <td className="px-5 py-3.5"><div className="w-16 h-3 bg-slate-100 rounded animate-pulse ml-auto" /></td>
                  </tr>
                ))
              ) : meetings.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-16 text-center">
                    <CalendarDays size={24} className="mx-auto text-slate-300 mb-3" />
                    <p className="text-[14px] font-semibold text-slate-700">No meetings yet</p>
                    <p className="text-[13px] text-slate-400 mt-1">No meetings have been scheduled for this account.</p>
                  </td>
                </tr>
              ) : (
                meetings.map(meeting => (
                  <tr key={meeting.id} data-testid={`meeting-row-${meeting.id}`} className="border-b border-slate-50 hover:bg-slate-50/60 transition-colors last:border-0">
                    {/* Account ID */}
                    <td className="px-5 py-3.5">
                      <span className="text-[12px] font-mono text-slate-400">#{id}</span>
                    </td>

                    {/* Meeting Type */}
                    <td className="px-5 py-3.5">
                      {(() => {
                        const label = meetingTypeLabel(meeting)
                        const Icon = label === '—' ? CalendarDays : getMeetingTypeIcon(label)
                        return (
                          <span className="inline-flex items-center gap-1.5 text-[12px] font-medium px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 ring-1 ring-blue-100 whitespace-nowrap">
                            <Icon size={11} className="shrink-0" />
                            {label}
                          </span>
                        )
                      })()}
                    </td>

                    {/* Account */}
                    <td className="px-5 py-3.5">
                      <p className="text-[13px] font-semibold text-slate-800 truncate max-w-[200px]">
                        {accountName || `Account #${id}`}
                      </p>
                    </td>

                    {/* Notes */}
                    <td className="px-5 py-3.5">
                      <span className="text-[12px] text-slate-400 truncate max-w-[260px] block">
                        {meeting.notes || '—'}
                      </span>
                    </td>

                    {/* Last Updated */}
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <span className="text-[12px] text-slate-500">
                        {fmtDate(meeting.updated_at ?? meeting.created_at)}
                      </span>
                    </td>

                    {/* Actions */}
                    <td className="px-5 py-3.5">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          data-testid={`meeting-row-${meeting.id}-edit`}
                          onClick={() => router.push(accountMeetingEditRoute(id ?? '', meeting.id))}
                          className="flex items-center gap-1 h-7 px-2.5 text-[12px] font-medium text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50 hover:border-slate-300 transition-all"
                        >
                          <Pencil size={11} />
                          Edit
                        </button>
                        <button
                          data-testid={`meeting-row-${meeting.id}-delete`}
                          onClick={() => { setDeleteError(null); setDeleteTarget(meeting) }}
                          className="flex items-center gap-1 h-7 px-2.5 text-[12px] font-medium text-red-600 border border-red-100 rounded-lg hover:bg-red-50 hover:border-red-200 transition-all"
                        >
                          <Trash2 size={11} />
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {!loading && meetings.length > 0 && (
          <div className="px-5 py-3 border-t border-slate-100">
            <p className="text-[12px] text-slate-400">
              {meetings.length} meeting{meetings.length === 1 ? '' : 's'}
            </p>
          </div>
        )}
      </div>

      {/* Delete confirmation modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm"
          onClick={() => !deleting && setDeleteTarget(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-center w-11 h-11 rounded-xl bg-red-50 mb-4">
              <Trash2 size={18} className="text-red-500" />
            </div>
            <h3 className="text-[15px] font-semibold text-slate-800">Delete Meeting</h3>
            <p className="text-[13px] text-slate-500 mt-1.5 leading-snug">
              Are you sure you want to delete this{' '}
              <span className="font-semibold text-slate-700">
                {meetingTypeLabel(deleteTarget)}
              </span>{' '}
              meeting? This action cannot be undone.
            </p>

            {deleteError && (
              <div className="mt-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5">
                <AlertCircle size={13} className="text-red-500 mt-0.5 shrink-0" />
                <p data-testid="meeting-delete-error" className="text-[12px] text-red-700">{deleteError}</p>
              </div>
            )}

            <div className="flex gap-2 mt-5">
              <button
                data-testid="meeting-delete-cancel"
                onClick={() => { setDeleteTarget(null); setDeleteError(null) }}
                disabled={deleting}
                className="flex-1 h-9 text-[13px] font-medium text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50 transition-all disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                data-testid="meeting-delete-confirm"
                onClick={handleDelete}
                disabled={deleting}
                className="flex-1 h-9 flex items-center justify-center gap-1.5 text-[13px] font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-all disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {deleting && (
                  <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                )}
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
    </PermissionGuard>
  )
}
