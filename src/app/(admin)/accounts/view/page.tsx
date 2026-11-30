'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  ArrowLeft, AlertCircle, Pencil, CalendarDays,
  Users, Building2, UserCheck, FileText, ExternalLink, PhoneOff, Gift,
} from 'lucide-react'
import clsx from 'clsx'
import { API_BASE, getToken } from '@/lib/auth'
import { useModulePermissions } from '@/hooks/usePermission'
import { accountEditRoute, accountMeetingsRoute } from '@/lib/routes'
import PermissionGuard from '@/components/PermissionGuard'

interface ViewContact {
  firstName: string
  lastName: string
}

interface ViewAssociate {
  id: number
  name: string
}

const labelCls = 'block text-[12px] font-semibold text-slate-600 uppercase tracking-wider mb-1.5'
const valueCls = 'h-10 px-3 flex items-center text-[13px] text-slate-700 border border-slate-100 rounded-lg bg-slate-50 truncate'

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

function SectionSkeleton({ rows = 2 }: { rows?: number }) {
  return (
    <div className="bg-white rounded-xl border border-slate-200/60 shadow-sm p-5 space-y-4">
      <div className="h-4 w-36 bg-slate-100 rounded animate-pulse" />
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-10 bg-slate-100 rounded-lg animate-pulse" />
      ))}
    </div>
  )
}

export default function ViewAccountPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const id = searchParams.get('id')
  const { canView: canViewMeetings } = useModulePermissions('view-meeting')
  const { canEdit: canEditAccount } = useModulePermissions('view-account')

  const [loading, setLoading]       = useState(true)
  const [fetchError, setFetchError] = useState<string | null>(null)

  const [accountId, setAccountId]       = useState<number | null>(null)
  const [creationDate, setCreationDate] = useState('')
  const [companyName, setCompanyName]   = useState('')
  const [contacts, setContacts]         = useState<ViewContact[]>([])

  const [orgType, setOrgType]     = useState('')
  const [address, setAddress]     = useState('')
  const [city, setCity]           = useState('')
  const [stateName, setStateName] = useState('')
  const [zipCode, setZipCode]     = useState('')
  const [email, setEmail]         = useState('')
  const [countryName, setCountryName] = useState('')
  const [phone, setPhone]         = useState('')
  const [mobile, setMobile]       = useState('')
  const [leadStatus, setLeadStatus] = useState('')
  const [doNotCall, setDoNotCall] = useState(false)
  const [hotelRewardPoints, setHotelRewardPoints] = useState(false)
  const [existingFile, setExistingFile] = useState<string | null>(null)
  const [associates, setAssociates] = useState<ViewAssociate[]>([])

  const didLoad = useRef(false)

  const fetchAll = useCallback(async () => {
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
      const res = await fetch(`${API_BASE}/api/leads/${id}`, { headers })
      const data = await res.json()
      if (!res.ok) {
        setFetchError(data?.message ?? 'Failed to load account.')
        return
      }

      const record = data.lead ?? data.data ?? data

      setAccountId(record.id ?? null)
      setCompanyName(record.company_title ?? record.account_name ?? '')
      setCreationDate(
        record.created_at
          ? new Date(record.created_at).toLocaleDateString('en-US', {
              year: 'numeric', month: 'long', day: 'numeric',
            })
          : '—'
      )

      const apiContacts: { first_name?: string; last_name?: string }[] = record.contacts ?? []
      setContacts(apiContacts.map(c => ({ firstName: c.first_name ?? '', lastName: c.last_name ?? '' })))

      setOrgType(record.organization_type?.title ?? '')
      setAddress(record.address ?? '')
      setCity(record.city ?? '')
      setStateName(record.state ?? '')
      setZipCode(record.zip ?? '')
      setEmail(record.email ?? '')
      setCountryName(record.country?.country_name ?? '')
      setPhone(record.phone ?? '')
      setMobile(record.mobile ?? '')
      setLeadStatus(record.lead_status?.title ?? '')
      setDoNotCall(!!record.do_not_call)
      setHotelRewardPoints((record.reward_point ?? 0) > 0)

      const docs: { file_url?: string; url?: string; path?: string }[] = record.documents ?? []
      setExistingFile(docs.length > 0 ? (docs[0].file_url ?? docs[0].url ?? docs[0].path ?? null) : null)

      const assigned: ViewAssociate[] = (record.associates ?? []).map(
        (a: { user_id: number; name?: string; user?: { first_name?: string; last_name?: string } }) => ({
          id: a.user_id,
          name: a.name ?? ([a.user?.first_name, a.user?.last_name].filter(Boolean).join(' ') || `Associate #${a.user_id}`),
        })
      )
      setAssociates(assigned)
    } catch {
      setFetchError('Unable to reach the server.')
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    if (didLoad.current) return
    didLoad.current = true
    fetchAll()
  }, [fetchAll])

  return (
    <PermissionGuard permission="view-account.view" redirect={false}>
      <div className="p-6">
        <button
          onClick={() => router.push('/accounts')}
          className="flex items-center gap-1.5 text-[13px] text-slate-500 hover:text-brand-navy transition-colors mb-5"
        >
          <ArrowLeft size={14} />
          Back to Accounts
        </button>

        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="text-xl font-bold text-slate-900 tracking-tight">Account Details</h2>
            <p className="text-[13px] text-slate-500 mt-0.5">
              {accountId ? `Account #${accountId} — ${companyName}` : 'View account details'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {canViewMeetings && id && (
              <button
                data-testid="account-view-meetings"
                onClick={() => router.push(accountMeetingsRoute(id))}
                className="flex items-center gap-1.5 h-9 px-4 text-[13px] font-medium text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50 transition-all"
              >
                <CalendarDays size={14} />
                Meetings
              </button>
            )}
            {canEditAccount && id && (
              <button
                data-testid="account-view-edit"
                onClick={() => router.push(accountEditRoute(id))}
                className="flex items-center gap-1.5 h-9 px-4 text-[13px] font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-all"
              >
                <Pencil size={14} />
                Edit
              </button>
            )}
          </div>
        </div>

        {loading && (
          <div className="space-y-5">
            <SectionSkeleton rows={2} />
            <SectionSkeleton rows={3} />
            <SectionSkeleton rows={6} />
            <SectionSkeleton rows={2} />
          </div>
        )}

        {!loading && fetchError && (
          <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3">
            <AlertCircle size={14} className="text-red-500 mt-0.5 shrink-0" />
            <div className="flex-1">
              <p data-testid="account-view-fetch-error" className="text-[13px] text-red-700">{fetchError}</p>
              <button
                data-testid="account-view-fetch-retry"
                onClick={fetchAll}
                className="text-[12px] font-semibold text-red-700 underline underline-offset-2 mt-1 hover:text-red-800"
              >
                Retry
              </button>
            </div>
          </div>
        )}

        {!loading && !fetchError && (
          <div className="space-y-5">
            {/* Account ID & Creation Date */}
            <div className="bg-white rounded-xl border border-slate-200/60 shadow-sm p-5">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className={labelCls}>Account ID</label>
                  <div className={clsx(valueCls, 'font-mono text-slate-500')}>#{accountId ?? '—'}</div>
                </div>
                <div>
                  <label className={labelCls}>Account Creation Date</label>
                  <div className={valueCls}>{creationDate}</div>
                </div>
              </div>
            </div>

            {/* Contact Details */}
            <div className="bg-white rounded-xl border border-slate-200/60 shadow-sm p-5">
              <div className="flex items-center gap-2 mb-4 pb-3 border-b border-slate-100">
                <Users size={15} className="text-brand-navy" />
                <h3 className="text-[14px] font-semibold text-slate-800">Contact Details</h3>
              </div>
              {contacts.length === 0 ? (
                <p data-testid="account-view-no-contacts" className="text-[13px] text-slate-400 py-2">No contacts on file.</p>
              ) : (
                <div className="space-y-2">
                  {contacts.map((c, idx) => (
                    <div key={idx} className="flex items-center gap-3 text-[13px] text-slate-700">
                      <span className="text-[12px] text-slate-400 w-4 text-right shrink-0">{idx + 1}</span>
                      <span data-testid={`account-view-contact-${idx}`} className="font-medium">
                        {[c.firstName, c.lastName].filter(Boolean).join(' ') || '—'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Account Details */}
            <div className="bg-white rounded-xl border border-slate-200/60 shadow-sm p-5">
              <div className="flex items-center gap-2 mb-4 pb-3 border-b border-slate-100">
                <Building2 size={15} className="text-brand-navy" />
                <h3 className="text-[14px] font-semibold text-slate-800">Account Details</h3>
              </div>

              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className={labelCls}>Company Name</label>
                    <div data-testid="account-view-company_name" className={valueCls}>{companyName || '—'}</div>
                  </div>
                  <div>
                    <label className={labelCls}>Organization Type</label>
                    <div className={valueCls}>{orgType || '—'}</div>
                  </div>
                </div>

                <div>
                  <label className={labelCls}>Address</label>
                  <div className={valueCls}>{address || '—'}</div>
                </div>

                <div className="grid grid-cols-3 gap-4">
                  <div>
                    <label className={labelCls}>City</label>
                    <div className={valueCls}>{city || '—'}</div>
                  </div>
                  <div>
                    <label className={labelCls}>State</label>
                    <div className={valueCls}>{stateName || '—'}</div>
                  </div>
                  <div>
                    <label className={labelCls}>Zip Code</label>
                    <div className={valueCls}>{zipCode || '—'}</div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className={labelCls}>Email</label>
                    <div data-testid="account-view-email" className={valueCls}>{email || '—'}</div>
                  </div>
                  <div>
                    <label className={labelCls}>Country</label>
                    <div className={valueCls}>{countryName || '—'}</div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className={labelCls}>Phone</label>
                    <div data-testid="account-view-phone" className={valueCls}>{phone || '—'}</div>
                  </div>
                  <div>
                    <label className={labelCls}>Mobile</label>
                    <div className={valueCls}>{mobile || '—'}</div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 items-end">
                  <div>
                    <label className={labelCls}>Lead Status</label>
                    <div className="h-10 flex items-center">
                      <span
                        data-testid="account-view-lead_status"
                        className={clsx(
                          'inline-block text-[11px] font-semibold px-2.5 py-1 rounded-full capitalize',
                          statusStyle(leadStatus)
                        )}
                      >
                        {leadStatus || '—'}
                      </span>
                    </div>
                  </div>
                  <div>
                    <label className={labelCls}>Document</label>
                    {existingFile ? (
                      <div className="h-10 flex items-center gap-1.5 text-[12px] text-slate-500">
                        <FileText size={12} className="shrink-0 text-slate-400" />
                        <a
                          href={existingFile}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-blue-600 hover:underline flex items-center gap-0.5 truncate max-w-[200px]"
                        >
                          {existingFile.split('/').pop()}
                          <ExternalLink size={10} className="shrink-0" />
                        </a>
                      </div>
                    ) : (
                      <div className={valueCls}>No document attached</div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-6 pt-1">
                  <span
                    data-testid="account-view-do_not_call"
                    className={clsx(
                      'flex items-center gap-1.5 text-[12px] font-medium px-2.5 py-1.5 rounded-full',
                      doNotCall ? 'bg-red-50 text-red-700' : 'bg-slate-100 text-slate-400'
                    )}
                  >
                    <PhoneOff size={12} />
                    Do Not Call: {doNotCall ? 'Yes' : 'No'}
                  </span>
                  <span
                    data-testid="account-view-hotel_reward_points"
                    className={clsx(
                      'flex items-center gap-1.5 text-[12px] font-medium px-2.5 py-1.5 rounded-full',
                      hotelRewardPoints ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-400'
                    )}
                  >
                    <Gift size={12} />
                    Hotel Reward Points: {hotelRewardPoints ? 'Yes' : 'No'}
                  </span>
                </div>
              </div>
            </div>

            {/* Associate Details */}
            <div className="bg-white rounded-xl border border-slate-200/60 shadow-sm p-5">
              <div className="flex items-center gap-2 mb-4 pb-3 border-b border-slate-100">
                <UserCheck size={15} className="text-brand-navy" />
                <h3 className="text-[14px] font-semibold text-slate-800">Associate Details</h3>
              </div>

              {associates.length === 0 ? (
                <p data-testid="account-view-no-associates" className="text-[13px] text-slate-400 py-2">No associates assigned.</p>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                  {associates.map(a => (
                    <div
                      key={a.id}
                      data-testid={`account-view-associate-${a.id}`}
                      className="flex items-center gap-2 px-3 py-2.5 rounded-lg border border-slate-100 bg-slate-50/60"
                    >
                      <span className="text-[13px] text-slate-700 truncate">{a.name}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </PermissionGuard>
  )
}
