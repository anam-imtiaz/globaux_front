'use client'

import { useState } from 'react'
import { CheckCircle2, UserPlus, FileText, AlertCircle, Clock, ChevronDown } from 'lucide-react'
import clsx from 'clsx'

type Category = 'all' | 'placements' | 'clients' | 'alerts'

const FILTERS: { id: Category; label: string }[] = [
  { id: 'all',        label: 'All' },
  { id: 'placements', label: 'Placements' },
  { id: 'clients',    label: 'Clients' },
  { id: 'alerts',     label: 'Alerts' },
]

const activities = [
  {
    id: 1,
    category: 'placements' as Category,
    title: 'Placement confirmed',
    description: 'Sarah Johnson → TechCorp Solutions · Senior DevOps Engineer',
    detail: 'Start: Nov 1 · Salary: $145K · Recruiter: James Chen · Remote',
    time: '2m ago',
    icon: CheckCircle2,
    iconBg: 'bg-emerald-50',
    iconColor: 'text-emerald-500',
  },
  {
    id: 2,
    category: 'clients' as Category,
    title: 'New client onboarded',
    description: 'GlobalFinance Ltd. signed a staffing agreement for 5 positions',
    detail: 'Value: $320K · Contact: David Park · 2 Analysts, 2 Engineers, 1 Manager',
    time: '1h ago',
    icon: UserPlus,
    iconBg: 'bg-brand-navy/[0.07]',
    iconColor: 'text-brand-navy',
  },
  {
    id: 3,
    category: 'alerts' as Category,
    title: 'Contract renewal due',
    description: 'DataVault Inc. contract expires in 7 days — action required',
    detail: 'Value: $180K · Deadline: Nov 27 · Account Manager: Lisa Torres',
    time: '3h ago',
    icon: AlertCircle,
    iconBg: 'bg-amber-50',
    iconColor: 'text-amber-500',
  },
  {
    id: 4,
    category: 'placements' as Category,
    title: 'Monthly report ready',
    description: 'October 2025 placement report is available for review',
    detail: '47 placements · $820K revenue · Top sector: Technology · Avg 18 days to fill',
    time: '5h ago',
    icon: FileText,
    iconBg: 'bg-violet-50',
    iconColor: 'text-violet-500',
  },
  {
    id: 5,
    category: 'placements' as Category,
    title: 'Interview scheduled',
    description: 'Marcus Lee · Final round with Nexus Healthcare at 14:00',
    detail: 'Role: Clinical Data Manager · 3-person panel · Feedback due EOD',
    time: '8h ago',
    icon: Clock,
    iconBg: 'bg-slate-100',
    iconColor: 'text-slate-500',
  },
]

export default function RecentActivity() {
  const [filter, setFilter] = useState<Category>('all')
  const [expandedId, setExpandedId] = useState<number | null>(null)
  const [doneIds, setDoneIds] = useState<Set<number>>(new Set())

  const visible = filter === 'all' ? activities : activities.filter((a) => a.category === filter)

  const handleDone = (e: React.MouseEvent, id: number) => {
    e.stopPropagation()
    setDoneIds((prev) => new Set([...prev, id]))
    setExpandedId((prev) => (prev === id ? null : prev))
  }

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200/60 p-6
      hover:shadow-md hover:border-slate-300/70 transition-all duration-200">

      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-[15px] font-semibold text-brand-navy">Recent Activity</h3>
          <p className="text-[12px] text-slate-400 mt-0.5">Latest updates across your network</p>
        </div>
        <button className="text-[12px] font-medium text-brand-navy/60
          hover:text-brand-navy hover:bg-brand-navy/[0.07]
          active:bg-brand-navy/[0.12] active:scale-[0.96]
          transition-all duration-150 px-3 py-1.5 rounded-lg">
          View all
        </button>
      </div>

      {/* Filter tabs */}
      <div className="flex gap-1 p-1 bg-slate-100 rounded-lg mb-5">
        {FILTERS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setFilter(tab.id)}
            className={clsx(
              'flex-1 py-1.5 text-[12px] font-medium rounded-md transition-all duration-150',
              'active:scale-[0.96]',
              filter === tab.id
                ? 'bg-white text-brand-navy shadow-sm'
                : 'text-slate-500 hover:text-brand-navy hover:bg-white/60'
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="relative">
        <div className="absolute left-[19px] top-3 bottom-3 w-px bg-slate-100" />

        <div className="space-y-1">
          {visible.length === 0 && (
            <p className="text-center text-[13px] text-slate-400 py-8">
              No {filter} activity
            </p>
          )}

          {visible.map((item) => {
            const Icon = item.icon
            const isExpanded = expandedId === item.id
            const isDone = doneIds.has(item.id)

            return (
              <div
                key={item.id}
                onClick={() => !isDone && setExpandedId((prev) => (prev === item.id ? null : item.id))}
                className={clsx(
                  'relative rounded-xl px-2 py-2.5 -mx-2 group',
                  'transition-all duration-200',
                  isDone
                    ? 'opacity-35 cursor-default'
                    : isExpanded
                      ? 'bg-brand-navy/[0.05] ring-1 ring-brand-navy/15 cursor-pointer'
                      : 'hover:bg-brand-navy/[0.04] cursor-pointer'
                )}
              >
                <div className="flex gap-4">
                  <div
                    className={clsx(
                      'w-10 h-10 rounded-xl flex items-center justify-center shrink-0 relative z-10 border-2 border-white',
                      'transition-transform duration-200',
                      !isDone && (isExpanded ? 'scale-105' : 'group-hover:scale-105'),
                      item.iconBg
                    )}
                  >
                    <Icon size={16} className={item.iconColor} />
                  </div>

                  <div className="flex-1 min-w-0 pt-1.5">
                    <div className="flex items-start justify-between gap-4">
                      <p
                        className={clsx(
                          'text-[13px] font-semibold leading-tight transition-colors duration-150',
                          isExpanded ? 'text-brand-navy' : 'text-slate-800 group-hover:text-brand-navy'
                        )}
                      >
                        {item.title}
                      </p>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-[11px] text-slate-400 tabular-nums">{item.time}</span>
                        {!isDone && (
                          <ChevronDown
                            size={13}
                            className={clsx(
                              'text-slate-300 transition-all duration-200',
                              isExpanded ? 'rotate-180 text-brand-navy' : 'group-hover:text-slate-400'
                            )}
                          />
                        )}
                      </div>
                    </div>
                    <p className="text-[12px] text-slate-500 mt-0.5 leading-relaxed">{item.description}</p>
                  </div>
                </div>

                {/* Expanded detail panel */}
                {isExpanded && !isDone && (
                  <div className="mt-3 ml-14 flex items-start gap-3">
                    <p className="flex-1 text-[12px] text-brand-navy/70 bg-brand-navy/[0.05] rounded-lg px-3 py-2 leading-relaxed">
                      {item.detail}
                    </p>
                    <button
                      onClick={(e) => handleDone(e, item.id)}
                      className="shrink-0 flex items-center gap-1.5 px-3 py-2 text-[12px] font-medium
                        bg-emerald-50 text-emerald-600 rounded-lg
                        hover:bg-emerald-100 active:scale-[0.96]
                        transition-all duration-150"
                    >
                      <CheckCircle2 size={13} />
                      Mark done
                    </button>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
