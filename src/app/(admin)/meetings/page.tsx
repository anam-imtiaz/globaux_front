'use client'

import { Fragment, useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  AlertCircle, CalendarDays, Pencil, Trash2,
  Phone, Video, Mail, MapPin, Monitor, RefreshCw, Coffee, MessageCircle, Users, Globe,
  ChevronDown, ChevronRight, Building2,
} from 'lucide-react'
import type { ApiMeeting } from '@/components/accounts/AccountTypes'
import { API_BASE, getToken } from '@/lib/auth'
import { useModulePermissions } from '@/hooks/usePermission'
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

interface MeetingRow {
  meetingId: number
  leadId: number
  accountName: string
  meeting: ApiMeeting
}

interface AssociateMeetingGroup {
  associateUserId: number
  associateName: string
  meetings: MeetingRow[]
}

export default function ViewMeetingPage() {
  const router = useRouter()
  const { canEdit, canDelete } = useModulePermissions('view-meeting')
  const [groups, setGroups] = useState<AssociateMeetingGroup[]>([])
  const [loading, setLoading] = useState(true)
  const [fetchError, setFetchError] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<{ meeting: ApiMeeting; leadId: number } | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [collapsedAccounts, setCollapsedAccounts] = useState<Set<string>>(new Set())
  const [collapsedAssociates, setCollapsedAssociates] = useState<Set<number>>(new Set())

  function toggleAccount(key: string) {
    setCollapsedAccounts(prev => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  function toggleAssociate(id: number) {
    setCollapsedAssociates(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const fetchData = useCallback(async () => {
    setLoading(true)
    setFetchError(null)
    try {
      const token = getToken()
      const headers: HeadersInit = token ? { Authorization: `Bearer ${token}` } : {}

      // Fetch all users to build the user_ids list for the meetings endpoint
      const usersRes = await fetch(`${API_BASE}/api/users`, { headers })
      const usersData = await usersRes.json()
      const users: { id: number; first_name?: string; last_name?: string; name?: string }[] =
        Array.isArray(usersData) ? usersData : (usersData.users ?? usersData.data ?? [])

      if (users.length === 0) {
        setGroups([])
        return
      }

      // Single call instead of N+1 lead + meeting fetches
      const params = new URLSearchParams()
      users.forEach(u => params.append('user_ids[]', String(u.id)))

      const res = await fetch(
        `${API_BASE}/api/lead-meetings/meetings-with-associates?${params.toString()}`,
        { headers }
      )
      const data = await res.json()

      if (!res.ok) {
        setFetchError(data?.message ?? 'Failed to load meetings.')
        return
      }

      // Handle multiple possible response shapes from the API
      const raw: Record<string, unknown>[] = Array.isArray(data)
        ? (data as Record<string, unknown>[])
        : ((data.data ?? data.associates ?? data.users ?? []) as Record<string, unknown>[])

      const built: AssociateMeetingGroup[] = raw
        .map((entry) => {
          const userId  = (entry.user_id ?? entry.id ?? 0) as number
          const name    = (entry.name ?? entry.user_name ?? entry.associate_name ?? `User #${userId}`) as string

          const rawMeetings = (Array.isArray(entry.meetings) ? entry.meetings : []) as Record<string, unknown>[]

          const meetings: MeetingRow[] = rawMeetings
            .map((m): MeetingRow | null => {
              const meeting   = m as unknown as ApiMeeting
              const lead      = (m.lead   ?? {}) as Record<string, unknown>
              const account   = (m.account ?? {}) as Record<string, unknown>

              const leadId = (
                m.lead_id ?? lead.id ?? account.id ?? 0
              ) as number

              const accountName = (
                lead.company_title ?? lead.account_name ?? lead.name ??
                account.company_title ?? account.name ??
                m.company_title ?? m.account_name ??
                `Account #${leadId}`
              ) as string

              if (!meeting.id || !leadId) return null
              return { meetingId: meeting.id, leadId, accountName, meeting }
            })
            .filter((r): r is MeetingRow => r !== null)

          return { associateUserId: userId, associateName: name, meetings }
        })
        .filter(g => g.meetings.length > 0)
        .sort((a, b) => a.associateName.localeCompare(b.associateName))

      setGroups(built)
    } catch {
      setFetchError('Unable to reach the server.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { fetchData() }, [fetchData])

  async function handleDelete() {
    if (!deleteTarget) return
    setDeleting(true)
    setDeleteError(null)
    try {
      const token = getToken()
      const res = await fetch(`${API_BASE}/api/meetings/${deleteTarget.meeting.id}`, {
        method: 'DELETE',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        setDeleteError(err?.message ?? 'Failed to delete meeting.')
        return
      }
      setGroups(prev =>
        prev
          .map(g => ({ ...g, meetings: g.meetings.filter(m => m.meetingId !== deleteTarget.meeting.id) }))
          .filter(g => g.meetings.length > 0)
      )
      setDeleteTarget(null)
    } catch {
      setDeleteError('Unable to reach the server.')
    } finally {
      setDeleting(false)
    }
  }

  const totalMeetings = groups.reduce((sum, g) => sum + g.meetings.length, 0)

  return (
    <div className="p-6 space-y-5">
      {/* Header */}
      <div>
        <h2 className="text-xl font-bold text-slate-900 tracking-tight">All Meetings</h2>
        {!loading && (
          <p className="text-[13px] text-slate-500 mt-0.5">
            {totalMeetings} meeting{totalMeetings === 1 ? '' : 's'} across {groups.length} associate{groups.length === 1 ? '' : 's'}
          </p>
        )}
      </div>

      {/* Fetch error */}
      {fetchError && (
        <div className="flex items-center gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3">
          <AlertCircle size={15} className="text-red-500 shrink-0" />
          <p className="text-[13px] text-red-700 flex-1">{fetchError}</p>
          <button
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
                {['Account ID', 'Meeting Type', 'Notes', 'Account', 'Last Updated', 'Action'].map((h, i) => (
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
                Array.from({ length: 8 }).map((_, i) => (
                  <tr key={i} className="border-b border-slate-50">
                    <td className="px-5 py-3.5"><div className="w-12 h-3 bg-slate-100 rounded animate-pulse" /></td>
                    <td className="px-5 py-3.5"><div className="w-28 h-3 bg-slate-100 rounded animate-pulse" /></td>
                    <td className="px-5 py-3.5"><div className="w-52 h-3 bg-slate-100 rounded animate-pulse" /></td>
                    <td className="px-5 py-3.5"><div className="w-36 h-3 bg-slate-100 rounded animate-pulse" /></td>
                    <td className="px-5 py-3.5"><div className="w-24 h-3 bg-slate-100 rounded animate-pulse" /></td>
                    <td className="px-5 py-3.5"><div className="w-20 h-3 bg-slate-100 rounded animate-pulse ml-auto" /></td>
                  </tr>
                ))
              ) : groups.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-16 text-center">
                    <CalendarDays size={24} className="mx-auto text-slate-300 mb-3" />
                    <p className="text-[14px] font-semibold text-slate-700">No meetings found</p>
                    <p className="text-[13px] text-slate-400 mt-1">No meetings have been scheduled yet.</p>
                  </td>
                </tr>
              ) : (
                groups.map(group => {
                  // Group meetings by account within this associate
                  const accountMap = new Map<string, MeetingRow[]>()
                  for (const row of group.meetings) {
                    const existing = accountMap.get(row.accountName) ?? []
                    existing.push(row)
                    accountMap.set(row.accountName, existing)
                  }
                  const accountEntries = Array.from(accountMap.entries())

                  const isAssociateCollapsed = collapsedAssociates.has(group.associateUserId)

                  return (
                    <Fragment key={group.associateUserId}>
                      {/* Associate header row */}
                      <tr
                        className="bg-slate-50/80 border-b border-slate-100 cursor-pointer hover:bg-slate-100/70 transition-colors select-none"
                        onClick={() => toggleAssociate(group.associateUserId)}
                      >
                        <td colSpan={6} className="px-5 py-2.5">
                          <div className="flex items-center gap-2">
                            {isAssociateCollapsed
                              ? <ChevronRight size={13} className="text-slate-400 shrink-0" />
                              : <ChevronDown size={13} className="text-slate-400 shrink-0" />
                            }
                            <div className="w-5 h-5 rounded bg-brand-navy flex items-center justify-center shrink-0">
                              <span className="text-[9px] font-bold text-white leading-none">
                                {group.associateName.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
                              </span>
                            </div>
                            <span className="text-[12px] font-semibold text-slate-700">{group.associateName}</span>
                            <span className="text-[11px] text-slate-400">
                              — {group.meetings.length} meeting{group.meetings.length === 1 ? '' : 's'} across {accountEntries.length} account{accountEntries.length === 1 ? '' : 's'}
                            </span>
                          </div>
                        </td>
                      </tr>

                      {/* Account sub-groups */}
                      {!isAssociateCollapsed && accountEntries.map(([accountName, rows]) => {
                        const accountKey = `${group.associateUserId}-${accountName}`
                        const isCollapsed = collapsedAccounts.has(accountKey)
                        return (
                          <Fragment key={accountKey}>
                            {/* Account collapsible header */}
                            <tr
                              className="border-b border-slate-100 bg-blue-50/40 cursor-pointer hover:bg-blue-50/70 transition-colors"
                              onClick={() => toggleAccount(accountKey)}
                            >
                              <td colSpan={6} className="px-5 py-2">
                                <div className="flex items-center gap-2 pl-4">
                                  {isCollapsed
                                    ? <ChevronRight size={13} className="text-slate-400 shrink-0" />
                                    : <ChevronDown size={13} className="text-slate-400 shrink-0" />
                                  }
                                  <Building2 size={13} className="text-blue-500 shrink-0" />
                                  <span className="text-[12px] font-medium text-slate-700">{accountName}</span>
                                  <span className="text-[11px] text-slate-400">
                                    — {rows.length} meeting{rows.length === 1 ? '' : 's'}
                                  </span>
                                </div>
                              </td>
                            </tr>

                            {/* Meeting rows (hidden when collapsed) */}
                            {!isCollapsed && rows.map(row => (
                              <tr
                                key={`${group.associateUserId}-${row.meetingId}`}
                                className="border-b border-slate-50 hover:bg-slate-50/60 transition-colors last:border-0"
                              >
                                <td className="px-5 py-3.5 pl-12">
                                  <span className="text-[12px] font-mono text-slate-400">#{row.leadId}</span>
                                </td>
                                <td className="px-5 py-3.5">
                                  {(() => {
                                    const label = meetingTypeLabel(row.meeting)
                                    const Icon = label === '—' ? CalendarDays : getMeetingTypeIcon(label)
                                    return (
                                      <span className="inline-flex items-center gap-1.5 text-[12px] font-medium px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 ring-1 ring-blue-100 whitespace-nowrap">
                                        <Icon size={11} className="shrink-0" />
                                        {label}
                                      </span>
                                    )
                                  })()}
                                </td>
                                <td className="px-5 py-3.5">
                                  <span className="text-[12px] text-slate-400 truncate max-w-[260px] block">
                                    {row.meeting.notes || '—'}
                                  </span>
                                </td>
                                <td className="px-5 py-3.5">
                                  <p className="text-[13px] font-semibold text-slate-800 truncate max-w-[200px]">
                                    {row.accountName}
                                  </p>
                                </td>
                                <td className="px-5 py-3.5 whitespace-nowrap">
                                  <span className="text-[12px] text-slate-500">
                                    {fmtDate(row.meeting.updated_at ?? row.meeting.created_at)}
                                  </span>
                                </td>
                                <td className="px-5 py-3.5">
                                  <div className="flex items-center justify-end gap-1.5">
                                    {canEdit && (
                                      <button
                                        onClick={() => router.push(accountMeetingEditRoute(row.leadId, row.meetingId))}
                                        className="flex items-center gap-1 h-7 px-2.5 text-[12px] font-medium text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50 hover:border-slate-300 transition-all"
                                      >
                                        <Pencil size={11} />
                                        Edit Meeting
                                      </button>
                                    )}
                                    {canDelete && (
                                      <button
                                        onClick={() => { setDeleteError(null); setDeleteTarget({ meeting: row.meeting, leadId: row.leadId }) }}
                                        className="flex items-center gap-1 h-7 px-2.5 text-[12px] font-medium text-red-600 border border-red-100 rounded-lg hover:bg-red-50 hover:border-red-200 transition-all"
                                      >
                                        <Trash2 size={11} />
                                        Delete Meeting
                                      </button>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </Fragment>
                        )
                      })}
                    </Fragment>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        {!loading && totalMeetings > 0 && (
          <div className="px-5 py-3 border-t border-slate-100">
            <p className="text-[12px] text-slate-400">
              {totalMeetings} meeting{totalMeetings === 1 ? '' : 's'}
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
                {meetingTypeLabel(deleteTarget.meeting)}
              </span>{' '}
              meeting? This action cannot be undone.
            </p>

            {deleteError && (
              <div className="mt-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5">
                <AlertCircle size={13} className="text-red-500 mt-0.5 shrink-0" />
                <p className="text-[12px] text-red-700">{deleteError}</p>
              </div>
            )}

            <div className="flex gap-2 mt-5">
              <button
                onClick={() => { setDeleteTarget(null); setDeleteError(null) }}
                disabled={deleting}
                className="flex-1 h-9 text-[13px] font-medium text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50 transition-all disabled:opacity-60"
              >
                Cancel
              </button>
              <button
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
  )
}
