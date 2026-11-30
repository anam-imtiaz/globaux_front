'use client'

import { Fragment, useEffect, useRef, useState } from 'react'
import { Pencil, PlusCircle, Eye, Info, Trash2, Search, X, ChevronDown, ChevronRight } from 'lucide-react'
import clsx from 'clsx'
import type { ApiLead, AssociateGroup } from './AccountTypes'

function fmtDate(d?: string | null) {
  if (!d) return '—'
  return new Date(d).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function statusStyle(s?: string | null) {
  const lower = (s ?? '').toLowerCase()
  if (lower === 'active')    return 'bg-emerald-100 text-emerald-800'
  if (lower === 'inactive')  return 'bg-slate-100 text-slate-500'
  if (lower === 'pending')   return 'bg-amber-100 text-amber-800'
  if (lower === 'closed')    return 'bg-red-100 text-red-800'
  if (lower === 'prospect')  return 'bg-pink-100 text-pink-800'
  if (lower === 'qualified') return 'bg-blue-100 text-blue-800'
  return 'bg-slate-100 text-slate-500'
}

interface Props {
  groups: AssociateGroup[]
  loading: boolean
  search: string
  onSearchChange: (v: string) => void
  statusFilter?: string | null
  onView?: (lead: ApiLead) => void
  onEdit?: (lead: ApiLead) => void
  onAddMeeting?: (lead: ApiLead) => void
  onViewMeetings?: (lead: ApiLead) => void
  onDelete?: (lead: ApiLead) => void
}

const GROUPS_PER_PAGE = 5

export default function AccountsView({
  groups,
  loading,
  search,
  onSearchChange,
  statusFilter,
  onView,
  onEdit,
  onAddMeeting,
  onViewMeetings,
  onDelete,
}: Props) {
  const [visibleCount, setVisibleCount] = useState(GROUPS_PER_PAGE)
  const [showSuggestions, setShowSuggestions] = useState(false)
  const [collapsedGroups, setCollapsedGroups] = useState<Set<number>>(new Set())

  function toggleGroup(id: number) {
    setCollapsedGroups(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }
  const sentinelRef = useRef<HTMLDivElement>(null)
  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const loadMoreRef = useRef<() => void>(() => {})
  const searchWrapperRef = useRef<HTMLDivElement>(null)

  // Reset visible count whenever filters change
  useEffect(() => { setVisibleCount(GROUPS_PER_PAGE) }, [search, statusFilter])

  // Close suggestions on outside click
  useEffect(() => {
    function onMouseDown(e: MouseEvent) {
      if (searchWrapperRef.current && !searchWrapperRef.current.contains(e.target as Node)) {
        setShowSuggestions(false)
      }
    }
    document.addEventListener('mousedown', onMouseDown)
    return () => document.removeEventListener('mousedown', onMouseDown)
  }, [])

  const suggestions = search.trim().length >= 1
    ? groups
        .flatMap(g => g.leads)
        .map(l => ({ id: l.id, name: l.company_title ?? l.account_name ?? '' }))
        .filter(a => a.name && a.name.toLowerCase().includes(search.toLowerCase()))
        .slice(0, 8)
    : []

  // Keep a stable ref to the load-more logic so the observer never needs re-attaching
  loadMoreRef.current = () => {
    setVisibleCount(prev => prev + GROUPS_PER_PAGE)
  }

  useEffect(() => {
    const el = sentinelRef.current
    const root = scrollContainerRef.current
    if (!el || !root) return
    const observer = new IntersectionObserver(
      entries => { if (entries[0].isIntersecting) loadMoreRef.current() },
      { root, rootMargin: '100px' }
    )
    observer.observe(el)
    return () => observer.unobserve(el)
  }, [])

  const q = search.toLowerCase()

  const filtered = groups
    .map(group => ({
      ...group,
      leads: group.leads.filter(lead => {
        const nameMatch = (lead.company_title ?? lead.account_name ?? '')
          .toLowerCase().includes(q)
        const idMatch = String(lead.id).includes(q)
        const searchOk = !q || nameMatch || idMatch

        const statusOk = !statusFilter ||
          (lead.lead_status?.title ?? '').toLowerCase() === statusFilter.toLowerCase()

        return searchOk && statusOk
      }),
    }))
    .filter(group => group.leads.length > 0)

  const visibleGroups = filtered.slice(0, visibleCount)
  const hasMore = visibleCount < filtered.length
  const totalVisible = filtered.reduce((sum, g) => sum + g.leads.length, 0)

  return (
    <div className="flex flex-col h-full gap-3">
      {/* Toolbar */}
      <div className="shrink-0 flex items-center gap-3">
        <div ref={searchWrapperRef} className="relative flex-1 max-w-sm">
          <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            data-testid="accounts-search"
            type="text"
            placeholder="Search by account name or ID…"
            value={search}
            onChange={e => { onSearchChange(e.target.value); setShowSuggestions(true) }}
            onFocus={() => { if (search.trim()) setShowSuggestions(true) }}
            maxLength={100}
            className="w-full pl-8 pr-8 h-9 text-[13px] bg-white border border-slate-200 rounded-lg
              placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-300 transition-all shadow-sm"
          />
          {search && (
            <button
              onClick={() => { onSearchChange(''); setShowSuggestions(false) }}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            >
              <X size={13} />
            </button>
          )}

          {showSuggestions && suggestions.length > 0 && (
            <div className="absolute z-20 left-0 right-0 top-full mt-1 bg-white rounded-lg border border-slate-200 shadow-lg overflow-hidden">
              <div className="max-h-56 overflow-y-auto">
                {suggestions.map(s => (
                  <button
                    key={s.id}
                    type="button"
                    onMouseDown={e => e.preventDefault()}
                    onClick={() => { onSearchChange(s.name); setShowSuggestions(false) }}
                    className="w-full flex items-center gap-2 px-3 py-2 hover:bg-slate-50 transition-colors text-left"
                  >
                    <Search size={11} className="text-slate-300 shrink-0" />
                    <span className="text-[13px] text-slate-700 truncate">{s.name}</span>
                    <span className="ml-auto text-[11px] text-slate-400 font-mono shrink-0">#{s.id}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
        {!loading && (
          <p className="text-[12px] text-slate-400 shrink-0">
            {totalVisible} account{totalVisible === 1 ? '' : 's'}
            {statusFilter ? ` · ${statusFilter}` : ''}
          </p>
        )}
      </div>

      {/* Scrollable table */}
      <div ref={scrollContainerRef} className="flex-1 min-h-0 overflow-y-auto bg-white border border-slate-200 rounded-lg">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="sticky top-0 z-10">
              <tr className="border-b border-slate-200 bg-white">
                <th className="px-5 py-3 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider w-32">
                  Account ID
                </th>
                <th className="px-5 py-3 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  Account Name (Company Name)
                </th>
                <th className="px-5 py-3 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider w-40">
                  Status
                </th>
                <th className="px-5 py-3 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider w-52">
                  Last Updated
                </th>
                <th className="px-5 py-3 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider w-36">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i} className="border-b border-slate-100">
                    <td className="px-5 py-3"><div className="h-3.5 w-10 bg-slate-100 rounded animate-pulse" /></td>
                    <td className="px-5 py-3"><div className="h-3.5 w-48 bg-slate-100 rounded animate-pulse" /></td>
                    <td className="px-5 py-3"><div className="h-3.5 w-20 bg-slate-100 rounded animate-pulse" /></td>
                    <td className="px-5 py-3"><div className="h-3.5 w-36 bg-slate-100 rounded animate-pulse" /></td>
                    <td className="px-5 py-3"><div className="h-3.5 w-24 bg-slate-100 rounded animate-pulse ml-auto" /></td>
                  </tr>
                ))
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-14 text-center text-[13px] text-slate-400">
                    {search || statusFilter ? 'No accounts match your filters.' : 'No accounts found.'}
                  </td>
                </tr>
              ) : (
                visibleGroups.map(group => {
                  const isCollapsed = collapsedGroups.has(group.associate_id)
                  return (
                  <Fragment key={group.associate_id}>
                    {/* Associate separator */}
                    <tr
                      key={`sep-${group.associate_id}`}
                      className="border-b border-slate-100 bg-slate-50/60 cursor-pointer hover:bg-slate-100/70 transition-colors select-none"
                      onClick={() => toggleGroup(group.associate_id)}
                    >
                      <td colSpan={5} className="px-5 py-2">
                        <div className="flex items-center gap-2">
                          {isCollapsed
                            ? <ChevronRight size={14} className="text-slate-400 shrink-0" />
                            : <ChevronDown size={14} className="text-slate-400 shrink-0" />
                          }
                          <span className="text-[13px] font-bold text-slate-800">{group.associate_name}</span>
                          <span className="text-[11px] text-slate-400 font-normal">
                            {group.leads.length} account{group.leads.length === 1 ? '' : 's'}
                          </span>
                        </div>
                      </td>
                    </tr>

                    {/* Account rows */}
                    {!isCollapsed && group.leads.map(lead => (
                      <tr
                        key={lead.id}
                        data-testid={`accounts-row-${lead.id}`}
                        className={clsx(
                          'border-b border-slate-100 hover:bg-slate-50 transition-colors last:border-0',
                          onEdit && 'cursor-pointer'
                        )}
                        onClick={() => onEdit?.(lead)}
                      >
                        <td className="px-5 py-3 text-[13px] text-slate-400 font-mono">#{lead.id}</td>
                        <td className="px-5 py-3 text-[13px] font-medium text-slate-800">
                          {lead.company_title ?? lead.account_name ?? '—'}
                        </td>
                        <td className="px-5 py-3">
                          <span className={clsx(
                            'inline-block text-[11px] font-semibold px-2.5 py-1 rounded-full capitalize',
                            statusStyle(lead.lead_status?.title)
                          )}>
                            {lead.lead_status?.title ?? '—'}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-[12px] text-slate-400 whitespace-nowrap">
                          {fmtDate(lead.updated_at)}
                        </td>
                        <td className="px-5 py-3" onClick={e => e.stopPropagation()}>
                          <div className="flex items-center justify-end gap-1">
                            {onView && (
                              <button
                                data-testid={`accounts-row-${lead.id}-view`}
                                onClick={() => onView(lead)}
                                title="View Account"
                                className="p-1.5 rounded text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                              >
                                <Info size={13} />
                              </button>
                            )}
                            {onEdit && (
                              <button
                                data-testid={`accounts-row-${lead.id}-edit`}
                                onClick={() => onEdit(lead)}
                                title="Edit"
                                className="p-1.5 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
                              >
                                <Pencil size={13} />
                              </button>
                            )}
                            {onAddMeeting && (
                              <button
                                data-testid={`accounts-row-${lead.id}-add-meeting`}
                                onClick={() => onAddMeeting(lead)}
                                title="Add Meeting"
                                className="p-1.5 rounded text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                              >
                                <PlusCircle size={15} />
                              </button>
                            )}
                            {onViewMeetings && (
                              <button
                                data-testid={`accounts-row-${lead.id}-view-meetings`}
                                onClick={() => onViewMeetings(lead)}
                                title="View Meetings"
                                className="p-1.5 rounded text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 transition-colors"
                              >
                                <Eye size={15} />
                              </button>
                            )}
                            {onDelete && (
                              <button
                                data-testid={`accounts-row-${lead.id}-delete`}
                                onClick={() => onDelete(lead)}
                                title="Delete"
                                className="p-1.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                              >
                                <Trash2 size={13} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </Fragment>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
        <div ref={sentinelRef} className="h-1" />
      </div>

      {!loading && !hasMore && filtered.length > 0 && (
        <p className="shrink-0 text-center text-[12px] text-slate-400 py-2">All accounts loaded</p>
      )}
    </div>
  )
}
