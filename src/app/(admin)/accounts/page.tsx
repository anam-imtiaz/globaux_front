'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Trash2, AlertCircle, Briefcase, Users, CheckCircle2, TrendingUp, Download } from 'lucide-react'
import clsx from 'clsx'
import AccountsView from '@/components/accounts/AccountsView'
import AccountSearchModal from '@/components/accounts/AccountSearchModal'
import type { ApiLead, ApiAccountItem, AssociateGroup } from '@/components/accounts/AccountTypes'
import { parseGroupedResponse } from '@/components/accounts/AccountTypes'
import { API_BASE, getToken } from '@/lib/auth'
import { isSafeDownloadUrl } from '@/lib/url'
import { useModulePermissions } from '@/hooks/usePermission'
import { accountViewRoute, accountEditRoute, accountMeetingAddRoute, accountMeetingsRoute } from '@/lib/routes'

interface StatCard {
  label: string
  value: number | string
  icon: React.ReactNode
  filter: string | null
  color: string
  activeColor: string
  testId: string
}

export default function AccountsPage() {
  const router = useRouter()
  const { canView, canAdd, canEdit, canDelete } = useModulePermissions('view-account')
  const { canAdd: canAddMeeting, canView: canViewMeetings } = useModulePermissions('view-meeting')
  const [groups, setGroups] = useState<AssociateGroup[]>([])
  const [loading, setLoading] = useState(true)
  const [fetchError, setFetchError] = useState<string | null>(null)
  const [searchModalOpen, setSearchModalOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<ApiLead | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const [statusFilter, setStatusFilter] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)

  const fetchData = useCallback(async () => {
    setLoading(true)
    setFetchError(null)
    try {
      const token = getToken()
      const headers: HeadersInit = token ? { Authorization: `Bearer ${token}` } : {}
      const res = await fetch(`${API_BASE}/api/leads/accounts-with-associates`, { headers })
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
  }, [])

  useEffect(() => { fetchData() }, [fetchData])

  const handleExport = useCallback(async () => {
    setExporting(true)
    setExportError(null)
    try {
      const token = getToken()
      const params = new URLSearchParams()
      if (search) params.set('search', search)
      if (statusFilter === 'active') params.set('active_only', '1')
      const res = await fetch(`${API_BASE}/api/leads/export-accounts-with-associates?${params}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      const json = await res.json().catch(() => null)
      if (!res.ok) {
        setExportError(json?.message ?? 'Export failed.')
        return
      }
      const fileUrl: string = json?.url ?? json?.file_url ?? json?.data?.url ?? json?.data ?? json
      if (typeof fileUrl !== 'string' || !fileUrl || !isSafeDownloadUrl(fileUrl)) {
        setExportError('Export failed: no file URL returned.')
        return
      }
      const filename = fileUrl.split('/').pop() ?? 'export.xlsx'
      const a = document.createElement('a')
      a.href = fileUrl
      a.download = filename
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
    } catch {
      setExportError('Export failed. Unable to reach the server.')
    } finally {
      setExporting(false)
    }
  }, [search, statusFilter])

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
  // An account with several associates appears once per associate group; count it once.
  const uniqueLeads = Array.from(new Map(allLeads.map(l => [l.id, l])).values())
  const totalAccounts = uniqueLeads.length
  const totalAssociates = groups.length
  const activeCount = uniqueLeads.filter(l => l.lead_status?.title?.toLowerCase() === 'active').length
  const prospectCount = uniqueLeads.filter(l => l.lead_status?.title?.toLowerCase() === 'prospect').length

  const statCards: StatCard[] = [
    {
      label: 'Total Accounts',
      value: loading ? '—' : totalAccounts,
      icon: <Briefcase size={18} />,
      filter: null,
      color: 'border-slate-200 text-slate-600 bg-white',
      activeColor: 'border-blue-400 bg-blue-50 text-blue-700',
      testId: 'accounts-stat-total',
    },
    {
      label: 'Associates',
      value: loading ? '—' : totalAssociates,
      icon: <Users size={18} />,
      filter: null,
      color: 'border-slate-200 text-slate-600 bg-white',
      activeColor: 'border-violet-400 bg-violet-50 text-violet-700',
      testId: 'accounts-stat-associates',
    },
    {
      label: 'Active',
      value: loading ? '—' : activeCount,
      icon: <CheckCircle2 size={18} />,
      filter: 'active',
      color: 'border-slate-200 text-slate-600 bg-white',
      activeColor: 'border-emerald-400 bg-emerald-50 text-emerald-700',
      testId: 'accounts-stat-active',
    },
    {
      label: 'Prospects',
      value: loading ? '—' : prospectCount,
      icon: <TrendingUp size={18} />,
      filter: 'prospect',
      color: 'border-slate-200 text-slate-600 bg-white',
      activeColor: 'border-pink-400 bg-pink-50 text-pink-700',
      testId: 'accounts-stat-prospect',
    },
  ]

  function handleStatClick(card: StatCard) {
    if (card.filter === null) {
      setStatusFilter(null)
      return
    }
    setStatusFilter(prev => (prev === card.filter ? null : card.filter))
  }

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Fixed top section */}
      <div className="shrink-0 px-6 pt-6 pb-3 space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">All Accounts</h2>
          <div className="flex items-center gap-2">
            <button
              data-testid="accounts-export"
              onClick={handleExport}
              disabled={exporting}
              className="flex items-center gap-1.5 px-3.5 h-8 bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 text-[13px] font-medium rounded-lg transition-colors disabled:opacity-60 disabled:cursor-not-allowed shadow-sm"
            >
              {exporting
                ? <span className="w-3.5 h-3.5 border-2 border-slate-300 border-t-slate-600 rounded-full animate-spin" />
                : <Download size={14} />}
              {exporting ? 'Exporting…' : 'Export'}
            </button>
            {canAdd && (
              <button
                data-testid="accounts-new-account"
                onClick={() => setSearchModalOpen(true)}
                className="flex items-center gap-1.5 px-3.5 h-8 bg-blue-600 hover:bg-blue-700 text-white text-[13px] font-medium rounded-lg transition-colors shrink-0"
              >
                New Account
              </button>
            )}
          </div>
        </div>

        {/* Stat cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {statCards.map(card => {
            const isActive = card.filter !== null && statusFilter === card.filter
            return (
              <button
                key={card.label}
                data-testid={card.testId}
                onClick={() => handleStatClick(card)}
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
            <p data-testid="accounts-fetch-error" className="text-[13px] text-red-700 flex-1">{fetchError}</p>
            <button
              data-testid="accounts-fetch-retry"
              onClick={fetchData}
              className="text-[12px] font-semibold text-red-700 underline underline-offset-2 hover:text-red-800"
            >
              Retry
            </button>
          </div>
        )}

        {/* Export error */}
        {exportError && (
          <div className="flex items-center gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3">
            <AlertCircle size={15} className="text-red-500 shrink-0" />
            <p data-testid="accounts-export-error" className="text-[13px] text-red-700 flex-1">{exportError}</p>
          </div>
        )}
      </div>

      {/* Scrollable table area */}
      <div className="flex-1 min-h-0 px-6 pb-6">
        <AccountsView
          groups={groups}
          loading={loading}
          search={search}
          onSearchChange={setSearch}
          statusFilter={statusFilter}
          onView={canView ? lead => router.push(accountViewRoute(lead.id)) : undefined}
          onEdit={canEdit ? lead => router.push(accountEditRoute(lead.id)) : undefined}
          onAddMeeting={canAddMeeting ? lead => router.push(accountMeetingAddRoute(lead.id)) : undefined}
          onViewMeetings={canViewMeetings ? lead => router.push(accountMeetingsRoute(lead.id)) : undefined}
          onDelete={canDelete ? lead => { setDeleteError(null); setDeleteTarget(lead) } : undefined}
        />
      </div>

      {searchModalOpen && (
        <AccountSearchModal
          onClose={() => setSearchModalOpen(false)}
          onNotFound={companyName => {
            setSearchModalOpen(false)
            router.push(`/accounts/add?q=${encodeURIComponent(companyName)}`)
          }}
          accounts={groups.flatMap(g => g.leads).map(l => ({
            id: l.id,
            company_name: l.company_title ?? l.account_name ?? '',
            status: l.lead_status?.title ?? null,
          }))}
        />
      )}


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
                <p data-testid="accounts-delete-error" className="text-[12px] text-red-700">{deleteError}</p>
              </div>
            )}

            <div className="flex gap-2 mt-5">
              <button
                data-testid="accounts-delete-cancel"
                onClick={() => { setDeleteTarget(null); setDeleteError(null) }}
                disabled={deleting}
                className="flex-1 h-9 text-[13px] font-medium text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50 transition-all disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                data-testid="accounts-delete-confirm"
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
