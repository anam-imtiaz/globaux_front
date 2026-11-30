'use client'

import { Suspense, useEffect, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  ArrowLeft, AlertCircle, Save, Plus, X,
  Users, Building2, UserCheck, CheckCircle2,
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

interface ApiCountry {
  id: number
  country_name: string
}

interface VerifiedCompany {
  id?: number
  company_name: string
  status?: string | null
}


let _contactKey = 0
function newContact(): Contact {
  return { id: String(++_contactKey), firstName: '', lastName: '' }
}

const inputCls =
  'w-full h-10 px-3 text-[13px] border border-slate-200 rounded-lg bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-300 transition-all'
const labelCls =
  'block text-[12px] font-semibold text-slate-600 uppercase tracking-wider mb-1.5'

function AddAccountForm() {
  const router = useRouter()
  const searchParams = useSearchParams()

  const [contacts, setContacts] = useState<Contact[]>([newContact()])

  const [companyName, setCompanyName] = useState(searchParams.get('q') ?? '')
  const [orgType, setOrgType] = useState('')
  const [address, setAddress] = useState('')
  const [city, setCity] = useState('')
  const [stateName, setStateName] = useState('')
  const [zipCode, setZipCode] = useState('')
  const [email, setEmail] = useState('')
  const [emailTouched, setEmailTouched] = useState(false)
  const [doNotCall, setDoNotCall] = useState(false)
  const [phone, setPhone] = useState('')
  const [phoneTouched, setPhoneTouched] = useState(false)
  const [mobile, setMobile] = useState('')
  const [mobileTouched, setMobileTouched] = useState(false)
  const [countryId, setCountryId] = useState('')
  const [leadStatus, setLeadStatus] = useState('')
  const [hotelRewardPoints, setHotelRewardPoints] = useState(false)
  const [uploadFile, setUploadFile] = useState<File | null>(null)

  const [associates, setAssociates] = useState<ApiUser[]>([])
  const [selectedAssociates, setSelectedAssociates] = useState<Set<number>>(new Set())
  const [countries, setCountries] = useState<ApiCountry[]>([])
  const [orgTypes, setOrgTypes] = useState<string[]>([])
  const [leadStatuses, setLeadStatuses] = useState<string[]>([])

  const [nextAccountId, setNextAccountId] = useState<number | null>(null)

  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [refDataError, setRefDataError] = useState<string | null>(null)
  const [refDataReloadKey, setRefDataReloadKey] = useState(0)

  // company-name verification
  const [verifyMatches, setVerifyMatches] = useState<VerifiedCompany[]>([])
  const [verifyDone, setVerifyDone] = useState(false)
  const [verifying, setVerifying] = useState(false)
  const [showDropdown, setShowDropdown] = useState(false)
  const companyWrapperRef = useRef<HTMLDivElement>(null)

  const creationDate = new Date().toLocaleDateString('en-US', {
    year: 'numeric', month: 'long', day: 'numeric',
  })

  // load users + countries on mount
  useEffect(() => {
    async function load() {
      setRefDataError(null)
      const token = getToken()
      const headers: HeadersInit = token ? { Authorization: `Bearer ${token}` } : {}
      const [usersRes, countriesRes, orgTypesRes, leadStatusesRes, leadsRes] = await Promise.allSettled([
        fetch(`${API_BASE}/api/users`, { headers }).then(r => r.json()),
        fetch(`${API_BASE}/api/countries`, { headers }).then(r => r.json()),
        fetch(`${API_BASE}/api/leads/organization-type-list`, { headers }).then(r => r.json()),
        fetch(`${API_BASE}/api/lead-statuses`, { headers }).then(r => r.json()),
        fetch(`${API_BASE}/api/leads`, { headers }).then(r => r.json()),
      ])

      if (usersRes.status === 'fulfilled') {
        const usersData = usersRes.value
        setAssociates(
          Array.isArray(usersData) ? usersData : (usersData.users ?? usersData.data ?? [])
        )
      }

      if (countriesRes.status === 'fulfilled') {
        const countriesData = countriesRes.value
        setCountries(
          Array.isArray(countriesData)
            ? countriesData
            : (countriesData.countries ?? countriesData.data ?? [])
        )
      }

      if (orgTypesRes.status === 'fulfilled') {
        const orgTypesData = orgTypesRes.value
        const rawTypes: unknown[] = Array.isArray(orgTypesData)
          ? orgTypesData
          : (orgTypesData.data ?? orgTypesData.types ?? [])
        setOrgTypes(
          rawTypes.map(item =>
            typeof item === 'string'
              ? item
              : ((item as Record<string, unknown>).name ??
                 (item as Record<string, unknown>).title ??
                 (item as Record<string, unknown>).type ??
                 '') as string
          ).filter(Boolean)
        )
      }

      if (leadStatusesRes.status === 'fulfilled') {
        const leadStatusesData = leadStatusesRes.value
        const rawStatuses: unknown[] = Array.isArray(leadStatusesData)
          ? leadStatusesData
          : (leadStatusesData.data ?? leadStatusesData.statuses ?? [])
        setLeadStatuses(
          rawStatuses.map(item =>
            typeof item === 'string'
              ? item
              : ((item as Record<string, unknown>).name ??
                 (item as Record<string, unknown>).title ??
                 (item as Record<string, unknown>).status ??
                 '') as string
          ).filter(Boolean)
        )
      }

      if (leadsRes.status === 'fulfilled') {
        const leadsData = leadsRes.value
        const leadsList: { id?: number }[] = Array.isArray(leadsData)
          ? leadsData
          : (leadsData.data ?? leadsData.leads ?? [])
        const maxId = leadsList.reduce((m, l) => ((l.id ?? 0) > m ? (l.id ?? 0) : m), 0)
        setNextAccountId(maxId + 1)
      }

      const failedCount = [usersRes, countriesRes, orgTypesRes, leadStatusesRes, leadsRes]
        .filter(r => r.status === 'rejected').length
      if (failedCount > 0) {
        setRefDataError('Some form data failed to load. Fields relying on it may be incomplete.')
      }
    }
    load()
  }, [refDataReloadKey])

  // debounced verify-company-name
  useEffect(() => {
    setVerifyDone(false)
    setVerifyMatches([])
    setShowDropdown(false)

    if (!companyName.trim()) return

    const timer = setTimeout(async () => {
      setVerifying(true)
      try {
        const token = getToken()
        const res = await fetch(
          `${API_BASE}/api/leads/verify-company-name/${encodeURIComponent(companyName.trim())}`,
          { headers: token ? { Authorization: `Bearer ${token}` } : {} }
        )
        const data = await res.json()
        const raw: unknown[] = Array.isArray(data)
          ? data
          : (data.data ?? data.leads ?? data.companies ?? [])

        const matches: VerifiedCompany[] = raw
          .map((item) => {
            if (typeof item === 'string') return { company_name: item }
            const r = item as Record<string, unknown>
            return {
              id: r.id as number | undefined,
              company_name: ((r.company_name ?? r.account_name ?? r.name ?? '') as string),
              status: (r.status ?? null) as string | null,
            }
          })
          .filter(m => m.company_name)

        setVerifyMatches(matches)
        setVerifyDone(true)
        setShowDropdown(matches.length > 0)
      } catch {
        setVerifyMatches([])
        setVerifyDone(false)
      } finally {
        setVerifying(false)
      }
    }, 350)

    return () => clearTimeout(timer)
  }, [companyName])

  // close dropdown on outside click
  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (
        companyWrapperRef.current &&
        !companyWrapperRef.current.contains(e.target as Node)
      ) {
        setShowDropdown(false)
      }
    }
    document.addEventListener('mousedown', onClickOutside)
    return () => document.removeEventListener('mousedown', onClickOutside)
  }, [])

  function addContact() {
    if (contacts.length >= 5) return
    setContacts(prev => [...prev, newContact()])
  }

  function removeContact(id: string) {
    setContacts(prev => prev.filter(c => c.id !== id))
  }

  function updateContact(id: string, field: 'firstName' | 'lastName', value: string) {
    setContacts(prev => prev.map(c => (c.id === id ? { ...c, [field]: value } : c)))
  }

  function toggleAssociate(id: number) {
    setSelectedAssociates(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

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
        account_name: companyName,
        company_name: companyName,
        org_type: orgType,
        address,
        city,
        state: stateName,
        zip_code: zipCode,
        email,
        do_not_call: doNotCall,
        phone,
        mobile,
        country_id: countryId ? Number(countryId) : null,
        status: leadStatus,
        hotel_reward_points: hotelRewardPoints,
        contacts: contacts.map(c => ({ first_name: c.firstName, last_name: c.lastName })),
        associate_ids: Array.from(selectedAssociates),
      }

      const res = await fetch(`${API_BASE}/api/leads`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (!res.ok) {
        setSaveError(data?.message ?? 'Failed to create account.')
        return
      }

      // upload file against the newly created lead if one was selected
      if (uploadFile && data?.id) {
        const fd = new FormData()
        fd.append('file', uploadFile)
        await fetch(`${API_BASE}/api/leads/${data.id}/upload`, {
          method: 'POST',
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          body: fd,
        }).catch(() => {/* non-critical */})
      }

      router.push(`/accounts/`)
    } catch {
      setSaveError('Unable to reach the server.')
    } finally {
      setSaving(false)
    }
  }

  const isAvailable = verifyDone && !verifying && verifyMatches.length === 0 && companyName.trim() !== ''
  const hasMatches  = verifyDone && !verifying && verifyMatches.length > 0

  return (
    <div className="p-6">
      <button
        onClick={() => router.push('/accounts')}
        className="flex items-center gap-1.5 text-[13px] text-slate-500 hover:text-brand-navy transition-colors mb-5"
      >
        <ArrowLeft size={14} />
        Back to Accounts
      </button>

      <div className="mb-6">
        <h2 className="text-xl font-bold text-slate-900 tracking-tight">New Account</h2>
        <p className="text-[13px] text-slate-500 mt-0.5">Fill in the details to create a new account</p>
      </div>

      {refDataError && (
        <div className="mb-5 flex items-center gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3">
          <AlertCircle size={15} className="text-amber-500 shrink-0" />
          <p data-testid="account-ref-data-error" className="text-[13px] text-amber-700 flex-1">{refDataError}</p>
          <button
            data-testid="account-ref-data-retry"
            onClick={() => setRefDataReloadKey(k => k + 1)}
            className="text-[12px] font-semibold text-amber-700 underline underline-offset-2 hover:text-amber-800"
          >
            Retry
          </button>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-5">

        {/* ── Account ID & Creation Date ─────────────────────────────────── */}
        <div className="bg-white rounded-xl border border-slate-200/60 shadow-sm p-5">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>Account ID</label>
              <div className="h-10 px-3 flex items-center border border-slate-100 rounded-lg bg-slate-50 select-none">
                <span className="text-[13px] font-mono text-slate-600">
                  {nextAccountId === null ? (
                    <span className="text-slate-400 text-[12px]">Loading…</span>
                  ) : nextAccountId}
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

        {/* ── Contact Details ────────────────────────────────────────────── */}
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

        {/* ── Account Details ────────────────────────────────────────────── */}
        <div className="bg-white rounded-xl border border-slate-200/60 shadow-sm p-5">
          <div className="flex items-center gap-2 mb-4 pb-3 border-b border-slate-100">
            <Building2 size={15} className="text-brand-navy" />
            <h3 className="text-[14px] font-semibold text-slate-800">Account Details</h3>
          </div>

          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">

              {/* ── Company Name with live verify ── */}
              <div ref={companyWrapperRef} className="relative">
                <label className={labelCls}>
                  Company Name <span className="text-red-500">*</span>
                </label>

                <div className="relative">
                  <input
                    data-testid="account-company_name"
                    type="text"
                    value={companyName}
                    required
                    readOnly
                    className={[
                      inputCls,
                      'cursor-not-allowed bg-slate-100',
                      hasMatches  ? 'border-amber-300' : '',
                      isAvailable ? 'border-emerald-300' : '',
                    ].join(' ')}
                    placeholder="Enter company name"
                    maxLength={150}
                  />

                  {/* spinner while calling API */}
                  {verifying && (
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 border-2 border-slate-200 border-t-blue-400 rounded-full animate-spin pointer-events-none" />
                  )}

                  {/* green check when available */}
                  {isAvailable && (
                    <CheckCircle2
                      size={14}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-emerald-500 pointer-events-none"
                    />
                  )}

                  {/* amber warning icon when matches exist */}
                  {hasMatches && !showDropdown && (
                    <AlertCircle
                      size={14}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-amber-500 pointer-events-none"
                    />
                  )}
                </div>

                {/* "available" feedback */}
                {isAvailable && (
                  <p className="mt-1.5 flex items-center gap-1 text-[11px] font-medium text-emerald-600">
                    <CheckCircle2 size={11} />
                    Name is available
                  </p>
                )}

                {/* dropdown: existing matches */}
                {showDropdown && verifyMatches.length > 0 && (
                  <div className="absolute z-20 left-0 right-0 top-full mt-1 bg-white rounded-lg border border-amber-200 shadow-lg overflow-hidden">
                    <div className="flex items-center gap-1.5 px-3 py-2 bg-amber-50 border-b border-amber-100">
                      <AlertCircle size={12} className="text-amber-500 shrink-0" />
                      <span className="text-[11px] font-semibold text-amber-700">
                        {verifyMatches.length === 1
                          ? 'Similar account already exists'
                          : `${verifyMatches.length} similar accounts already exist`}
                      </span>
                    </div>
                    <div className="max-h-44 overflow-y-auto divide-y divide-slate-50">
                      {verifyMatches.map((m, i) => (
                        <button
                          key={i}
                          type="button"
                          onMouseDown={e => e.preventDefault()}
                          onClick={() => { setCompanyName(m.company_name); setShowDropdown(false) }}
                          className="w-full flex items-center justify-between gap-3 px-3 py-2.5 hover:bg-slate-50 transition-colors text-left"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <Building2 size={13} className="text-slate-400 shrink-0" />
                            <span className="text-[13px] text-slate-700 truncate">
                              {m.company_name}
                            </span>
                          </div>
                          {m.status && (
                            <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
                              m.status === 'active'
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-slate-100 text-slate-500'
                            }`}>
                              {m.status.charAt(0).toUpperCase() + m.status.slice(1)}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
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
                <label className={labelCls}>Lead Status</label>
                <select
                  data-testid="account-lead_status"
                  value={leadStatus}
                  onChange={e => setLeadStatus(e.target.value)}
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
                <label className={labelCls}>Select File to Upload</label>
                <input
                  data-testid="account-file"
                  type="file"
                  onChange={e => setUploadFile(e.target.files?.[0] ?? null)}
                  className="w-full h-10 px-3 text-[13px] border border-slate-200 rounded-lg bg-slate-50 cursor-pointer file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:text-[12px] file:font-semibold file:text-blue-600 file:bg-blue-50 hover:file:bg-blue-100 transition-all"
                />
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

        {/* ── Associate Details ──────────────────────────────────────────── */}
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
            Create Account
          </button>
        </div>
      </form>
    </div>
  )
}

export default function AddAccountPage() {
  return (
    <PermissionGuard permission="view-account.create" redirect={false}>
      <Suspense fallback={<div className="p-6 text-[13px] text-slate-400">Loading…</div>}>
        <AddAccountForm />
      </Suspense>
    </PermissionGuard>
  )
}
