'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Trash2, AlertCircle, Briefcase, CheckCircle2, TrendingUp } from 'lucide-react'
import clsx from 'clsx'
import AccountsView from '@/components/accounts/AccountsView'
import type { ApiLead, ApiAccountItem, AssociateGroup } from '@/components/accounts/AccountTypes'
import { parseGroupedResponse } from '@/components/accounts/AccountTypes'
import { API_BASE, getToken, getUserDisplayName } from '@/lib/auth'
import { useAuth } from '@/context/AuthContext'
import { useModulePermissions } from '@/hooks/usePermission'
import { accountEditRoute, accountMeetingAddRoute, accountMeetingsRoute } from '@/lib/routes'

export default function MyAccountsPage() {
  const router = useRouter()
  const { user } = useAuth()
  const { canEdit, canDelete } = useModulePermissions('my-account')
  const { canAdd: canAddMeeting, canView: canViewMeetings } = useModulePermissions('view-meeting')
  const [groups, setGroups] = useState<AssociateGroup[]>([])
  const [loading, setLoading] = useState(true)
  const [fetchError, setFetchError] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<ApiLead | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [statusFilter, setStatusFilter] = useState<string | null>(null)
  const [search, setSearch] = useState('')

  const userId = Number(user?.id)

  const fetchData = useCallback(async () => {
    if (!userId) return
    setLoading(true)
    setFetchError(null)
    try {
      const token = getToken()
      const headers: HeadersInit = token ? { Authorization: `Bearer ${token}` } : {}
      const res = await fetch(
        `${API_BASE}/api/leads/accounts-with-associates?user_ids[]=${userId}`,
        { headers }
      )
      const json = await res.json()
      if (!res.ok) {
        setFetchError(json?.message ?? 'Failed to load accounts.')
        return
      }
      const raw = json.data ?? json
      if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
        setGroups(parseGroupedResponse(raw as Record<string, { accounts: ApiAccountItem[] }>))
      }
    } catch {
      setFetchError('Unable to reach the server.')
    } finally {
      setLoading(false)
    }
  }, [userId])

  useEffect(() => { fetchData() }, [fetchData])

  async function handleDelete() {
    if (!deleteTarget) return
    setDeleting(true)
    setDeleteError(null)
    try {
      const token = getToken()
      const res = await fetch(`${API_BASE}/api/leads/${deleteTarget.id}`, {
        method: 'DELETE',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}))
        setDeleteError(errData?.message ?? 'Failed to delete account.')
        return
      }
      setGroups(prev =>
        prev
          .map(g => ({ ...g, leads: g.leads.filter(l => l.id !== deleteTarget.id) }))
          .filter(g => g.leads.length > 0)
      )
      setDeleteTarget(null)
    } catch {
      setDeleteError('Unable to reach the server.')
    } finally {
      setDeleting(false)
    }
  }

  const allLeads = groups.flatMap(g => g.leads)
  const activeCount = allLeads.filter(l => l.lead_status?.title?.toLowerCase() === 'active').length
  const prospectCount = allLeads.filter(l => l.lead_status?.title?.toLowerCase() === 'prospect').length

  const statCards = [
    {
      label: 'Total Accounts',
      value: loading ? '—' : allLeads.length,
      icon: <Briefcase size={18} />,
      filter: null as string | null,
      color: 'border-slate-200 text-slate-600 bg-white',
      activeColor: 'border-blue-400 bg-blue-50 text-blue-700',
    },
    {
      label: 'Active',
      value: loading ? '—' : activeCount,
      icon: <CheckCircle2 size={18} />,
      filter: 'active' as string | null,
      color: 'border-slate-200 text-slate-600 bg-white',
      activeColor: 'border-emerald-400 bg-emerald-50 text-emerald-700',
    },
    {
      label: 'Prospects',
      value: loading ? '—' : prospectCount,
      icon: <TrendingUp size={18} />,
      filter: 'prospect' as string | null,
      color: 'border-slate-200 text-slate-600 bg-white',
      activeColor: 'border-pink-400 bg-pink-50 text-pink-700',
    },
  ]

  return (
    <div className="p-6 space-y-5">
      {/* Header */}
      <div>
        <h2 className="text-xl font-bold text-slate-900 tracking-tight">My Accounts</h2>
        {getUserDisplayName(user) && (
          <p className="text-[13px] text-slate-500 mt-0.5">{getUserDisplayName(user)}</p>
        )}
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {statCards.map(card => {
          const isActive = card.filter !== null && statusFilter === card.filter
          return (
            <button
              key={card.label}
              onClick={() => {
                if (card.filter === null) return
                setStatusFilter(prev => prev === card.filter ? null : card.filter)
              }}
              className={clsx(
                'flex items-center gap-3 px-4 py-3.5 rounded-xl border transition-all text-left shadow-sm',
                isActive ? card.activeColor : card.color + ' hover:border-slate-300 hover:shadow',
                card.filter === null && 'cursor-default'
              )}
            >
              <span className={clsx('shrink-0', isActive ? '' : 'text-slate-400')}>
                {card.icon}
              </span>
              <div>
                <p className="text-xl font-bold leading-none">{card.value}</p>
                <p className={clsx('text-[11px] mt-1', isActive ? 'opacity-80' : 'text-slate-500')}>{card.label}</p>
              </div>
            </button>
          )
        })}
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

      <AccountsView
        groups={groups}
        loading={loading}
        search={search}
        onSearchChange={setSearch}
        statusFilter={statusFilter}
        onEdit={canEdit ? lead => router.push(accountEditRoute(lead.id)) : undefined}
        onAddMeeting={canAddMeeting ? lead => router.push(accountMeetingAddRoute(lead.id)) : undefined}
        onViewMeetings={canViewMeetings ? lead => router.push(accountMeetingsRoute(lead.id)) : undefined}
        onDelete={canDelete ? lead => { setDeleteError(null); setDeleteTarget(lead) } : undefined}
      />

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
            <h3 className="text-[15px] font-semibold text-slate-800">Delete Account</h3>
            <p className="text-[13px] text-slate-500 mt-1.5 leading-snug">
              Are you sure you want to delete{' '}
              <span className="font-semibold text-slate-700">
                {deleteTarget.company_title ?? deleteTarget.account_name ?? `Account #${deleteTarget.id}`}
              </span>?
              This action cannot be undone.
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
