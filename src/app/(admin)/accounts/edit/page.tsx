'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  ArrowLeft, AlertCircle, Save, Plus, X,
  Users, Building2, UserCheck, FileText, ExternalLink,
} from 'lucide-react'
import { API_BASE, getToken } from '@/lib/auth'
import { isValidPhone, PHONE_ERROR_MESSAGE } from '@/lib/phone'
import { isValidEmail, EMAIL_ERROR_MESSAGE } from '@/lib/email'
import type { ApiUser } from '@/components/users/UserModal'
import PermissionGuard from '@/components/PermissionGuard'

interface Contact {
  id: string
  firstName: string
  lastName: string
}

interface ApiCountry { id: number; country_name: string }

let _key = 0
function newContact(): Contact {
  return { id: String(++_key), firstName: '', lastName: '' }
}

const inputCls =
  'w-full h-10 px-3 text-[13px] border border-slate-200 rounded-lg bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-300 transition-all'
const labelCls =
  'block text-[12px] font-semibold text-slate-600 uppercase tracking-wider mb-1.5'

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

export default function EditAccountPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const id = searchParams.get('id')

  // ── load state ──────────────────────────────────────────────────────────────
  const [loading, setLoading]       = useState(true)
  const [fetchError, setFetchError] = useState<string | null>(null)
  const [saving, setSaving]         = useState(false)
  const [saveError, setSaveError]   = useState<string | null>(null)

  // ── account meta (read-only display) ────────────────────────────────────────
  const [accountId, setAccountId]         = useState<number | null>(null)
  const [creationDate, setCreationDate]   = useState('')
  const [companyName, setCompanyName]     = useState('')

  // ── contact rows ─────────────────────────────────────────────────────────────
  const [contacts, setContacts] = useState<Contact[]>([newContact()])

  // ── account detail fields ────────────────────────────────────────────────────
  const [orgType, setOrgType]           = useState('')
  const [address, setAddress]           = useState('')
  const [city, setCity]                 = useState('')
  const [stateName, setStateName]       = useState('')
  const [zipCode, setZipCode]           = useState('')
  const [email, setEmail]               = useState('')
  const [emailTouched, setEmailTouched] = useState(false)
  const [countryId, setCountryId]       = useState('')
  const [phone, setPhone]               = useState('')
  const [phoneTouched, setPhoneTouched]   = useState(false)
  const [mobile, setMobile]             = useState('')
  const [mobileTouched, setMobileTouched] = useState(false)
  const [leadStatus, setLeadStatus]     = useState('')
  const [doNotCall, setDoNotCall]       = useState(false)
  const [hotelRewardPoints, setHotelRewardPoints] = useState(false)
  const [uploadFile, setUploadFile]     = useState<File | null>(null)
  const [existingFile, setExistingFile] = useState<string | null>(null)

  // ── reference data ───────────────────────────────────────────────────────────
  const [associates, setAssociates]         = useState<ApiUser[]>([])
  const [selectedAssociates, setSelectedAssociates] = useState<Set<number>>(new Set())
  const [countries, setCountries]           = useState<ApiCountry[]>([])
  const [orgTypes, setOrgTypes]             = useState<string[]>([])
  const [leadStatuses, setLeadStatuses]     = useState<string[]>([])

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
      const token   = getToken()
      const headers: HeadersInit = token ? { Authorization: `Bearer ${token}` } : {}

      const [leadRes, usersRes, countriesRes, orgTypesRes, statusesRes] = await Promise.all([
        fetch(`${API_BASE}/api/leads/${id}`, { headers }),
        fetch(`${API_BASE}/api/users`, { headers }),
        fetch(`${API_BASE}/api/countries?per_page=1000&sort_by=country_name&sort_dir=asc`, { headers }),
        fetch(`${API_BASE}/api/leads/organization-type-list`, { headers }),
        fetch(`${API_BASE}/api/lead-statuses`, { headers }),
      ])

      // Parse all JSON in parallel so every setState below runs synchronously
      // in one block — prevents the country dropdown from rendering with a value
      // but an empty options list.
      const [leadData, usersData, countriesData, orgTypesData, statusesData] = await Promise.all([
        leadRes.json(),
        usersRes.json(),
        countriesRes.json(),
        orgTypesRes.json(),
        statusesRes.json(),
      ])

      if (!leadRes.ok) {
        setFetchError(leadData?.message ?? 'Failed to load account.')
        return
      }

      const record = leadData.lead ?? leadData.data ?? leadData

      // ── meta ──
      setAccountId(record.id ?? null)
      setCompanyName(record.company_title ?? record.account_name ?? '')
      setCreationDate(
        record.created_at
          ? new Date(record.created_at).toLocaleDateString('en-US', {
              year: 'numeric', month: 'long', day: 'numeric',
            })
          : '—'
      )
      // ── contacts ──
      const apiContacts: { first_name?: string; last_name?: string }[] =
        record.contacts ?? []
      setContacts(
        apiContacts.length > 0
          ? apiContacts.map(c => ({
              id: String(++_key),
              firstName: c.first_name ?? '',
              lastName: c.last_name ?? '',
            }))
          : [newContact()]
      )

      // ── account detail fields ──
      setOrgType(record.organization_type?.title ?? '')
      setAddress(record.address ?? '')
      setCity(record.city ?? '')
      setStateName(record.state ?? '')
      setZipCode(record.zip ?? '')
      setEmail(record.email ?? '')
      const countryIdVal = record.country_id ?? record.country?.id
      setCountryId(countryIdVal == null ? '' : String(countryIdVal))
      setPhone(record.phone ?? '')
      setMobile(record.mobile ?? '')
      setLeadStatus(record.lead_status?.title ?? '')
      setDoNotCall(!!record.do_not_call)
      setHotelRewardPoints((record.reward_point ?? 0) > 0)

      // ── existing document ──
      const docs: { file_url?: string; url?: string; path?: string; name?: string }[] =
        record.documents ?? []
      setExistingFile(
        docs.length > 0 ? (docs[0].file_url ?? docs[0].url ?? docs[0].path ?? null) : null
      )

      // ── pre-select currently assigned associates ──
      const assigned: number[] = (record.associates ?? []).map(
        (a: { user_id: number }) => a.user_id
      )
      setSelectedAssociates(new Set(assigned))

      // ── reference lists (set together with record data in the same render) ──
      setAssociates(
        Array.isArray(usersData) ? usersData : (usersData.users ?? usersData.data ?? [])
      )
      setCountries(
        Array.isArray(countriesData) ? countriesData : (countriesData.countries ?? countriesData.data ?? [])
      )

      const rawTypes: unknown[] = Array.isArray(orgTypesData)
        ? orgTypesData
        : (orgTypesData.data ?? orgTypesData.types ?? [])
      setOrgTypes(
        rawTypes.map(item =>
          typeof item === 'string'
            ? item
            : (((item as Record<string, unknown>).title ?? (item as Record<string, unknown>).name ?? '') as string)
        ).filter(Boolean)
      )

      const rawStatuses: unknown[] = Array.isArray(statusesData)
        ? statusesData
        : (statusesData.data ?? statusesData.statuses ?? [])
      setLeadStatuses(
        rawStatuses.map(item =>
          typeof item === 'string'
            ? item
            : (((item as Record<string, unknown>).title ?? (item as Record<string, unknown>).name ?? '') as string)
        ).filter(Boolean)
      )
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

  // ── contact helpers ──────────────────────────────────────────────────────────
  function addContact() {
    if (contacts.length >= 5) return
    setContacts(prev => [...prev, newContact()])
  }
  function removeContact(id: string) {
    setContacts(prev => prev.filter(c => c.id !== id))
  }
  function updateContact(id: string, field: 'firstName' | 'lastName', value: string) {
    setContacts(prev => prev.map(c => c.id === id ? { ...c, [field]: value } : c))
  }

  function toggleAssociate(id: number) {
    setSelectedAssociates(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  // ── save ─────────────────────────────────────────────────────────────────────
  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    setSaveError(null)
    if (!isValidPhone(phone)) {
      setSaveError('Please enter a valid Phone number.')
      return
    }
    if (!isValidPhone(mobile)) {
      setSaveError('Please enter a valid Mobile number.')
      return
    }
    if (!isValidEmail(email)) {
      setSaveError('Please enter a valid Email address.')
      return
    }
    setSaving(true)
    try {
      const token = getToken()
      const payload = {
        company_name: companyName,
        org_type: orgType || undefined,
        address: address || undefined,
        city: city || undefined,
        state: stateName || undefined,
        zip_code: zipCode || undefined,
        email: email || undefined,
        phone: phone || undefined,
        mobile: mobile || undefined,
        country_id: countryId ? Number(countryId) : null,
        status: leadStatus,
        do_not_call: doNotCall,
        hotel_reward_points: hotelRewardPoints,
        contacts: contacts
          .filter(c => c.firstName.trim())
          .map(c => ({ first_name: c.firstName, last_name: c.lastName })),
        associate_ids: Array.from(selectedAssociates),
      }

      const res = await fetch(`${API_BASE}/api/leads/${id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (!res.ok) {
        setSaveError(data?.message ?? 'Failed to save account.')
        return
      }

      if (uploadFile) {
        const fd = new FormData()
        fd.append('file', uploadFile)
        await fetch(`${API_BASE}/api/leads/${id}/upload`, {
          method: 'POST',
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          body: fd,
        }).catch(() => {/* non-critical */})
      }

      router.push('/accounts')
    } catch {
      setSaveError('Unable to reach the server.')
    } finally {
      setSaving(false)
    }
  }

  // ── render ───────────────────────────────────────────────────────────────────
  return (
    <PermissionGuard permission="view-account.edit" redirect={false}>
    <div className="p-6">
      <button
        onClick={() => router.push('/accounts')}
        className="flex items-center gap-1.5 text-[13px] text-slate-500 hover:text-brand-navy transition-colors mb-5"
      >
        <ArrowLeft size={14} />
        Back to Accounts
      </button>

      <div className="mb-6">
        <h2 className="text-xl font-bold text-slate-900 tracking-tight">Edit Account</h2>
        <p className="text-[13px] text-slate-500 mt-0.5">
          {accountId ? `Account #${accountId} — ${companyName}` : 'Update account details'}
        </p>
      </div>

      {/* ── loading skeletons ── */}
      {loading && (
        <div className="space-y-5">
          <SectionSkeleton rows={2} />
          <SectionSkeleton rows={3} />
          <SectionSkeleton rows={6} />
          <SectionSkeleton rows={2} />
        </div>
      )}

      {/* ── fetch error ── */}
      {!loading && fetchError && (
        <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3">
          <AlertCircle size={14} className="text-red-500 mt-0.5 shrink-0" />
          <div className="flex-1">
            <p data-testid="account-fetch-error" className="text-[13px] text-red-700">{fetchError}</p>
            <button
              data-testid="account-fetch-retry"
              onClick={fetchAll}
              className="text-[12px] font-semibold text-red-700 underline underline-offset-2 mt-1 hover:text-red-800"
            >
              Retry
            </button>
          </div>
        </div>
      )}

      {/* ── form ── */}
      {!loading && !fetchError && (
        <form onSubmit={handleSave} className="space-y-5">

          {/* Account ID & Creation Date */}
          <div className="bg-white rounded-xl border border-slate-200/60 shadow-sm p-5">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className={labelCls}>Account ID</label>
                <div className="h-10 px-3 flex items-center border border-slate-100 rounded-lg bg-slate-50">
                  <span className="text-[12px] font-mono text-slate-500">
                    {accountId ?? '—'}
                  </span>
                </div>
              </div>
              <div>
                <label className={labelCls}>Account Creation Date</label>
                <div className="h-10 px-3 flex items-center text-[13px] text-slate-600 border border-slate-100 rounded-lg bg-slate-50">
                  {creationDate}
                </div>
              </div>
            </div>
          </div>

          {/* Contact Details */}
          <div className="bg-white rounded-xl border border-slate-200/60 shadow-sm p-5">
            <div className="flex items-center gap-2 mb-4 pb-3 border-b border-slate-100">
              <Users size={15} className="text-brand-navy" />
              <h3 className="text-[14px] font-semibold text-slate-800">Contact Details</h3>
            </div>

            <div className="space-y-3 mb-4">
              {contacts.map((c, idx) => (
                <div key={c.id} className="flex items-end gap-3">
                  <span className="text-[12px] text-slate-400 w-4 text-right shrink-0 pb-2.5">
                    {idx + 1}
                  </span>
                  <div className="flex-1 grid grid-cols-2 gap-3">
                    <div>
                      {idx === 0 && <label className={labelCls}>First Name</label>}
                      <input
                        data-testid={`account-contact-${c.id}-first_name`}
                        type="text"
                        value={c.firstName}
                        onChange={e => updateContact(c.id, 'firstName', e.target.value)}
                        className={inputCls}
                        placeholder="First name"
                        maxLength={100}
                      />
                    </div>
                    <div>
                      {idx === 0 && <label className={labelCls}>Last Name</label>}
                      <input
                        data-testid={`account-contact-${c.id}-last_name`}
                        type="text"
                        value={c.lastName}
                        onChange={e => updateContact(c.id, 'lastName', e.target.value)}
                        className={inputCls}
                        placeholder="Last name"
                        maxLength={100}
                      />
                    </div>
                  </div>
                  {contacts.length > 1 ? (
                    <button
                      type="button"
                      data-testid={`account-contact-${c.id}-remove`}
                      onClick={() => removeContact(c.id)}
                      className="shrink-0 w-7 h-7 mb-1.5 flex items-center justify-center text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-all"
                    >
                      <X size={13} />
                    </button>
                  ) : (
                    <div className="w-7 shrink-0" />
                  )}
                </div>
              ))}
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                data-testid="account-add-contact"
                onClick={addContact}
                disabled={contacts.length >= 5}
                className="flex items-center gap-1.5 h-8 px-3 text-[12px] font-semibold text-blue-600 border border-blue-200 rounded-lg hover:bg-blue-50 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Plus size={12} />
                Add Contact
              </button>
              <span className="text-[11px] text-slate-400 italic">Add contact person up to 5</span>
            </div>
          </div>

          {/* Account Details */}
          <div className="bg-white rounded-xl border border-slate-200/60 shadow-sm p-5">
            <div className="flex items-center gap-2 mb-4 pb-3 border-b border-slate-100">
              <Building2 size={15} className="text-brand-navy" />
              <h3 className="text-[14px] font-semibold text-slate-800">Account Details</h3>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                {/* Company Name — read-only */}
                <div>
                  <label className={labelCls}>Company Name</label>
                  <div className="relative">
                    <input
                      data-testid="account-company_name"
                      type="text"
                      value={companyName}
                      readOnly
                      className={`${inputCls} cursor-not-allowed bg-slate-100 text-slate-500`}
                      maxLength={150}
                    />
                  </div>
                  <p className="mt-1 text-[11px] text-slate-400">Company name cannot be changed</p>
                </div>

                <div>
                  <label className={labelCls}>Organization Type</label>
                  <select
                    data-testid="account-org_type"
                    value={orgType}
                    onChange={e => setOrgType(e.target.value)}
                    className={inputCls}
                  >
                    <option value="">— Select type —</option>
                    {orgTypes.map(o => (
                      <option key={o} value={o}>{o}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className={labelCls}>Address</label>
                <input
                  data-testid="account-address"
                  type="text"
                  value={address}
                  onChange={e => setAddress(e.target.value)}
                  className={inputCls}
                  placeholder="Street address"
                  maxLength={255}
                />
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className={labelCls}>City</label>
                  <input
                    data-testid="account-city"
                    type="text"
                    value={city}
                    onChange={e => setCity(e.target.value)}
                    className={inputCls}
                    placeholder="City"
                    maxLength={100}
                  />
                </div>
                <div>
                  <label className={labelCls}>State</label>
                  <input
                    data-testid="account-state"
                    type="text"
                    value={stateName}
                    onChange={e => setStateName(e.target.value)}
                    className={inputCls}
                    placeholder="State / Province"
                    maxLength={100}
                  />
                </div>
                <div>
                  <label className={labelCls}>Zip Code</label>
                  <input
                    data-testid="account-zip_code"
                    type="text"
                    value={zipCode}
                    onChange={e => setZipCode(e.target.value)}
                    className={inputCls}
                    placeholder="Zip / Postal code"
                    maxLength={20}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className={labelCls}>Email</label>
                  <input
                    data-testid="account-email"
                    type="email"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    onBlur={() => setEmailTouched(true)}
                    className={`${inputCls}${emailTouched && !isValidEmail(email) ? ' border-red-300 focus:border-red-400 focus:ring-red-100' : ''}`}
                    placeholder="email@company.com"
                    maxLength={255}
                  />
                  {emailTouched && !isValidEmail(email) && (
                    <p className="mt-1 text-[11px] text-red-500">{EMAIL_ERROR_MESSAGE}</p>
                  )}
                </div>
                <div>
                  <label className={labelCls}>Country</label>
                  <select
                    data-testid="account-country_id"
                    value={countryId}
                    onChange={e => setCountryId(e.target.value)}
                    className={inputCls}
                  >
                    <option value="">— Select country —</option>
                    {countries.map(c => (
                      <option key={c.id} value={String(c.id)}>{c.country_name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className={labelCls}>Phone</label>
                  <input
                    data-testid="account-phone"
                    type="text"
                    value={phone}
                    onChange={e => setPhone(e.target.value)}
                    onBlur={() => setPhoneTouched(true)}
                    className={`${inputCls}${phoneTouched && !isValidPhone(phone) ? ' border-red-300 focus:border-red-400 focus:ring-red-100' : ''}`}
                    placeholder="+1 555 000 0000"
                    maxLength={20}
                  />
                  {phoneTouched && !isValidPhone(phone) && (
                    <p className="mt-1 text-[11px] text-red-500">{PHONE_ERROR_MESSAGE}</p>
                  )}
                </div>
                <div>
                  <label className={labelCls}>Mobile</label>
                  <input
                    data-testid="account-mobile"
                    type="text"
                    value={mobile}
                    onChange={e => setMobile(e.target.value)}
                    onBlur={() => setMobileTouched(true)}
                    className={`${inputCls}${mobileTouched && !isValidPhone(mobile) ? ' border-red-300 focus:border-red-400 focus:ring-red-100' : ''}`}
                    placeholder="+1 555 000 0001"
                    maxLength={20}
                  />
                  {mobileTouched && !isValidPhone(mobile) && (
                    <p className="mt-1 text-[11px] text-red-500">{PHONE_ERROR_MESSAGE}</p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className={labelCls}>Lead Status <span className="text-red-500">*</span></label>
                  <select
                    data-testid="account-lead_status"
                    value={leadStatus}
                    onChange={e => setLeadStatus(e.target.value)}
                    required
                    className={inputCls}
                  >
                    <option value="">— Select status —</option>
                    {leadStatuses.map(s => (
                      <option key={s} value={s} className="capitalize">
                        {s.charAt(0).toUpperCase() + s.slice(1)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className={labelCls}>Upload Document</label>
                  <input
                    data-testid="account-file"
                    type="file"
                    onChange={e => setUploadFile(e.target.files?.[0] ?? null)}
                    className="w-full h-10 px-3 text-[13px] border border-slate-200 rounded-lg bg-slate-50 cursor-pointer file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:text-[12px] file:font-semibold file:text-blue-600 file:bg-blue-50 hover:file:bg-blue-100 transition-all"
                  />
                  {existingFile && !uploadFile && (
                    <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-slate-500">
                      <FileText size={11} className="shrink-0 text-slate-400" />
                      <span>Attached:</span>
                      <a
                        href={existingFile}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-blue-600 hover:underline flex items-center gap-0.5 truncate max-w-[160px]"
                      >
                        {existingFile.split('/').pop()}
                        <ExternalLink size={10} className="shrink-0" />
                      </a>
                    </div>
                  )}
                  {uploadFile && (
                    <p className="mt-1.5 text-[11px] text-emerald-600">
                      New file selected — will replace existing on save
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-6 pt-1">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    data-testid="account-do_not_call"
                    type="checkbox"
                    checked={doNotCall}
                    onChange={e => setDoNotCall(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-2 focus:ring-blue-100"
                  />
                  <span className="text-[13px] text-slate-700 font-medium">Do Not Call</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    data-testid="account-hotel_reward_points"
                    type="checkbox"
                    checked={hotelRewardPoints}
                    onChange={e => setHotelRewardPoints(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-2 focus:ring-blue-100"
                  />
                  <span className="text-[13px] text-slate-700 font-medium">Hotel Reward Points</span>
                </label>
              </div>
            </div>
          </div>

          {/* Associate Details */}
          <div className="bg-white rounded-xl border border-slate-200/60 shadow-sm p-5">
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <UserCheck size={15} className="text-brand-navy" />
                <h3 className="text-[14px] font-semibold text-slate-800">Associate Details</h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="account-check-all-associates"
                  onClick={() => setSelectedAssociates(new Set(associates.map(a => a.id)))}
                  className="h-7 px-3 text-[12px] font-semibold text-blue-600 border border-blue-200 rounded-lg hover:bg-blue-50 transition-all"
                >
                  Check All
                </button>
                <button
                  type="button"
                  data-testid="account-uncheck-all-associates"
                  onClick={() => setSelectedAssociates(new Set())}
                  className="h-7 px-3 text-[12px] font-semibold text-slate-500 border border-slate-200 rounded-lg hover:bg-slate-50 transition-all"
                >
                  Uncheck All
                </button>
              </div>
            </div>

            {associates.length === 0 ? (
              <p className="text-[13px] text-slate-400 py-2">No associates available.</p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                {associates.map(a => (
                  <label
                    key={a.id}
                    className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg border border-slate-100 hover:bg-slate-50 cursor-pointer transition-all"
                  >
                    <input
                      data-testid={`account-associate-${a.id}`}
                      type="checkbox"
                      checked={selectedAssociates.has(a.id)}
                      onChange={() => toggleAssociate(a.id)}
                      className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-2 focus:ring-blue-100 shrink-0"
                    />
                    <span className="text-[13px] text-slate-700 truncate">
                      {a.first_name} {a.last_name}
                    </span>
                  </label>
                ))}
              </div>
            )}
          </div>

          {saveError && (
            <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5">
              <AlertCircle size={13} className="text-red-500 mt-0.5 shrink-0" />
              <p data-testid="account-error" className="text-[12px] text-red-700">{saveError}</p>
            </div>
          )}

          <div className="flex items-center justify-between pb-6">
            <button
              type="button"
              data-testid="account-cancel"
              onClick={() => router.push('/accounts')}
              disabled={saving}
              className="h-9 px-4 text-[13px] font-medium text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50 transition-all disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="submit"
              data-testid="account-submit"
              disabled={saving}
              className="flex items-center gap-1.5 h-9 px-5 text-[13px] font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-all disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {saving ? (
                <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <Save size={14} />
              )}
              Save Changes
            </button>
          </div>
        </form>
      )}
    </div>
    </PermissionGuard>
  )
}
