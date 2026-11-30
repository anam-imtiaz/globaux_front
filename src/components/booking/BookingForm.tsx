'use client'

import React, { useCallback, useEffect, useRef, useState } from 'react'
import {
  Tag, AlertCircle, Save, Calendar,
  Building2, Hash, GitBranch, Phone, Mail, User,
  DollarSign, Briefcase, MessageSquare, AtSign, ChevronRight, ChevronLeft, Check,
  Plus, Trash2, UploadCloud, X, File as FileIcon, Percent,
} from 'lucide-react'
import clsx from 'clsx'
import { API_BASE, getToken } from '@/lib/auth'
import { cachedFetch } from '@/lib/fetchCache'
import { isValidPhone, formatPhoneInput, PHONE_ERROR_MESSAGE } from '@/lib/phone'
import { isValidEmail, isValidEmailList, cleanLegacyEmailValue, EMAIL_ERROR_MESSAGE, EMAIL_LIST_ERROR_MESSAGE } from '@/lib/email'
import type { ApiBooking, BookingItem, AssociateItem, ApiEventDocument } from './BookingTypes'
import DatePicker from './DatePicker'
import MoneyInput from './MoneyInput'
import PercentInput from './PercentInput'
import { isValidPercent, PERCENT_ERROR_MESSAGE } from '@/lib/percent'

interface ApiBrand {
  id: number
  name: string
  title: string
  parent_id: number | null
}

interface ApiBrandProperty {
  id: number
  title: string
  brand_id?: number | null
  address_1?: string | null
  address_2?: string | null
  city?: string | null
  state?: string | null
  zip_code?: string | null
  country_id?: number | null
}

interface ApiCountry {
  id: number
  country_name: string
}

interface ApiAssociate {
  id: number
  name: string
  full_name?: string
  first_name?: string
  last_name?: string
  role?: string
}

interface ApiCurrency {
  id: number
  name: string
  currency_name: string
  currency_code: string
}

interface ApiCompany {
  id: number
  title: string
}

interface ApiRevenueType {
  id: number
  name: string
  title: string
}

interface ApiLeadership {
  id: number
  name: string
  title: string
}
const PROGRAM_TERMS = ['Master', 'Individual']

// Booking Item dropdown: these room types are pinned to the top in this order;
// every other revenue type follows alphabetically.
const PINNED_BOOK_ITEMS = ['single', 'double', 'suite']

function compareBookItems(a: ApiRevenueType, b: ApiRevenueType): number {
  const rank = (t: ApiRevenueType) => {
    const i = PINNED_BOOK_ITEMS.indexOf((t.title || t.name || '').trim().toLowerCase())
    return i === -1 ? PINNED_BOOK_ITEMS.length : i
  }
  return rank(a) - rank(b) || (a.title || a.name || '').localeCompare(b.title || b.name || '')
}

let _keyCounter = 0
function newItem(): BookingItem {
  return { _key: String(++_keyCounter), book_item: '', quantity: '', contracted_rate: '', commissionable_rate: '' }
}
function newAssociate(): AssociateItem {
  return { _key: String(++_keyCounter), associate_id: '', associate_split: '', gs_leadership: '' }
}

const MAX_FILES = 5

const STEPS = [
  { label: 'Basic Info' },
  { label: 'Brand Details' },
  { label: 'Booking Details' },
  { label: 'Revenue' },
  { label: 'Associates' },
  { label: 'Documents' },
]

interface Props {
  booking?: ApiBooking
  onSuccess: (saved: ApiBooking) => void
  onCancel: () => void
}

// Style constants — defined outside the component so they are stable references
const input = 'w-full pl-9 pr-3 h-10 text-[13px] border border-slate-200 rounded-lg bg-white focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all placeholder:text-slate-300'
const select = 'w-full pl-9 pr-3 h-10 text-[13px] border border-slate-200 rounded-lg bg-white focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all appearance-none'
const disabledInput = 'w-full pl-9 pr-3 h-10 text-[13px] border border-slate-100 rounded-lg bg-slate-50 text-slate-400 cursor-not-allowed'
const label = 'block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1'
const iconCls = 'absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none'
const groupTitle = 'text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-3 mt-1'

function Field({ icon: Icon, children }: { icon: React.ElementType; children: React.ReactNode }) {
  return (
    <div className="relative">
      <Icon size={13} className={iconCls} />
      {children}
    </div>
  )
}

function Req({ children }: { children: React.ReactNode }) {
  return (
    <label className={label}>
      {children} <span className="text-red-500 normal-case tracking-normal">*</span>
    </label>
  )
}

function toRefList<T>(raw: unknown, ...keys: string[]): T[] {
  if (Array.isArray(raw)) return raw as T[]
  const r = raw as Record<string, unknown>
  for (const k of keys) if (Array.isArray(r[k])) return r[k] as T[]
  return []
}

// The API may cap per_page below what we ask for, so keep requesting pages until
// meta.last_page is reached instead of trusting a single per_page=1000 call.
async function fetchAllPages(url: string, headers: HeadersInit, ...keys: string[]): Promise<unknown[]> {
  const sep = url.includes('?') ? '&' : '?'
  const first = await fetch(`${url}${sep}page=1`, { headers }).then(r => r.json())
  const items: unknown[] = [...toRefList<unknown>(first, ...keys)]
  const lastPage = Number(first?.meta?.last_page ?? first?.last_page ?? 1)
  for (let p = 2; p <= lastPage; p++) {
    const next = await fetch(`${url}${sep}page=${p}`, { headers }).then(r => r.json())
    items.push(...toRefList<unknown>(next, ...keys))
  }
  return items
}

// Top-level brands can come back with parent_id null, undefined, 0 or "" —
// normalize so none of them are dropped from the Brand dropdown.
function parentOf(b: ApiBrand): number | null {
  const p = b.parent_id as unknown
  return p === null || p === undefined || p === '' || Number(p) === 0 ? null : Number(p)
}

interface DescendantBrand extends ApiBrand {
  depth: number
}

// Depth-first walk of every brand nested (at any depth) under rootId, keeping
// each branch's children grouped under it and tracking nesting depth so the
// dropdown can indent grandchildren under their immediate parent.
function collectDescendantBrands(brands: ApiBrand[], rootId: number): DescendantBrand[] {
  const childrenByParent = new Map<number, ApiBrand[]>()
  for (const b of brands) {
    const parent = parentOf(b)
    if (parent === null) continue
    const siblings = childrenByParent.get(parent) ?? []
    siblings.push(b)
    childrenByParent.set(parent, siblings)
  }

  const result: DescendantBrand[] = []
  const walk = (parentId: number, depth: number) => {
    for (const child of childrenByParent.get(parentId) ?? []) {
      result.push({ ...child, depth })
      walk(Number(child.id), depth + 1)
    }
  }
  walk(rootId, 0)
  return result
}

// The Mail Adv Invoice select stores/expects the strings 'true'/'false', but the API can
// return this as an actual boolean or 0/1 — normalize so a saved "No" isn't mistaken for unset.
function toYesNoString(v: unknown): string {
  if (v === null || v === undefined || v === '') return ''
  if (v === true || v === 'true' || v === 1 || v === '1') return 'true'
  if (v === false || v === 'false' || v === 0 || v === '0') return 'false'
  return String(v)
}

export default function BookingForm({ booking, onSuccess, onCancel }: Props) {
  const isEdit = booking !== undefined
  const todayDate = new Date().toISOString().split('T')[0]

  const [step, setStep] = useState(0)

  // ── Basic info ────────────────────────────────────────────────────────────
  // Booking Title and Program Name are the same value — one state backs both inputs
  // so editing either keeps them in sync, and both are sent as title/program_name.
  const [title, setTitle] = useState(booking?.title || booking?.program_name || '')
  // The API has no booking_date column — a booking's date is when it was created.
  const [bookingDate] = useState((booking?.booking_date ?? booking?.created_at)?.slice(0, 10) ?? todayDate)

  // ── Brand detail ──────────────────────────────────────────────────────────
  const [brandId, setBrandId] = useState<string>(booking?.brand_id?.toString() ?? '')
  const [subBrandId, setSubBrandId] = useState<string>(booking?.sub_brand_id?.toString() ?? '')
  const [brandPropertyId, setBrandPropertyId] = useState<string>(booking?.property_id?.toString() ?? '')
  const [address1, setAddress1] = useState(booking?.address_1 ?? '')
  const [address2, setAddress2] = useState(booking?.address_2 ?? '')
  const [city, setCity] = useState(booking?.city ?? '')
  const [addrState, setAddrState] = useState(booking?.state ?? '')
  const [zipCode, setZipCode] = useState(booking?.zip_code ?? '')
  const [countryId, setCountryId] = useState<string>(booking?.country_id?.toString() ?? '')

  // ── Booking Details ───────────────────────────────────────────────────────
  const [currency, setCurrency] = useState(booking?.currency_id?.toString() ?? '')
  const [company, setCompany] = useState(booking?.company_id?.toString() ?? '')
  const [programTerm, setProgramTerm] = useState(booking?.program_term ?? '')
  const [programStartDate, setProgramStartDate] = useState(booking?.start_date?.slice(0, 10) ?? '')
  const [programEndDate, setProgramEndDate] = useState(booking?.end_date?.slice(0, 10) ?? '')
  const [salesContact, setSalesContact] = useState(booking?.sales_contact ?? '')
  const [salesPhone, setSalesPhone] = useState(booking?.sales_phone ?? '')
  const [salesPhoneTouched, setSalesPhoneTouched] = useState(false)
  const [salesEmail, setSalesEmail] = useState(booking?.sales_email ?? '')
  const [salesEmailTouched, setSalesEmailTouched] = useState(false)
  const [accountant, setAccountant] = useState(booking?.accountant_contact ?? '')
  const [accountantPhone, setAccountantPhone] = useState(booking?.accountant_phone ?? '')
  const [accountantPhoneTouched, setAccountantPhoneTouched] = useState(false)
  const [accountantEmail, setAccountantEmail] = useState(booking?.accountant_email ?? '')
  const [accountantEmailTouched, setAccountantEmailTouched] = useState(false)
  const [associateComments, setAssociateComments] = useState(booking?.associate_comments ?? '')
  const [ccEmails, setCcEmails] = useState(cleanLegacyEmailValue(booking?.cc_email))
  const [ccEmailsTouched, setCcEmailsTouched] = useState(false)
  const [mailAdvInvoice, setMailAdvInvoice] = useState(() => toYesNoString(booking?.advance_invoice))
  const [mailAdvInvoiceTouched, setMailAdvInvoiceTouched] = useState(false)

  // ── Revenue Details ───────────────────────────────────────────────────────
  const [placementFee, setPlacementFee] = useState(booking?.percent_fee ?? '')
  const [bookingItems, setBookingItems] = useState<BookingItem[]>(() => {
    if (booking?.booking_items?.length) {
      return booking.booking_items.map(it => {
        const raw = it as unknown as { book_item?: string | number; revenue_type_id?: number; revenue_type?: { id?: number } }
        const bookItemId = raw.book_item ?? raw.revenue_type_id ?? raw.revenue_type?.id ?? ''
        return { ...it, book_item: bookItemId === '' ? '' : String(bookItemId), _key: String(++_keyCounter) }
      })
    }
    return [newItem()]
  })

  // ── Associate Information ─────────────────────────────────────────────────
  const [associateItems, setAssociateItems] = useState<AssociateItem[]>(() => {
    if (booking?.associate_items?.length) {
      return booking.associate_items.map(it => ({
        _key: String(++_keyCounter),
        associate_id: String((it as any).user_id ?? it.associate_id ?? ''),
        associate_split: String((it as any).percent_split ?? it.associate_split ?? ''),
        gs_leadership: String(it.gs_leadership ?? ''),
      }))
    }
    return [newAssociate()]
  })

  // ── Documents ─────────────────────────────────────────────────────────────
  const [existingDocuments, setExistingDocuments] = useState<ApiEventDocument[]>(booking?.documents ?? [])
  const [deletedDocIds, setDeletedDocIds] = useState<number[]>([])
  const [uploadedFiles, setUploadedFiles] = useState<File[]>([])
  const [isDragging, setIsDragging] = useState(false)
  const [fileError, setFileError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  // Mutable ref so handleSubmit always reads the latest file list regardless of closure age
  const uploadedFilesRef = useRef<File[]>([])

  // ── Form meta ─────────────────────────────────────────────────────────────
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [nextId, setNextId] = useState<number | null>(null)

  // ── Reference data ────────────────────────────────────────────────────────
  const [allBrands, setAllBrands] = useState<ApiBrand[]>([])
  const [parentBrands, setParentBrands] = useState<ApiBrand[] | null>(null)
  const [brandsLoading, setBrandsLoading] = useState(true)
  const [allProperties, setAllProperties] = useState<ApiBrandProperty[]>([])
  const [propertiesLoading, setPropertiesLoading] = useState(false)
  const [allCountries, setAllCountries] = useState<ApiCountry[]>([])
  const [allAssociates, setAllAssociates] = useState<ApiAssociate[]>([])
  const [associatesLoading, setAssociatesLoading] = useState(true)
  const [allCurrencies, setAllCurrencies] = useState<ApiCurrency[]>([])
  const [allCompanies, setAllCompanies] = useState<ApiCompany[]>([])
  const [allRevenueTypes, setAllRevenueTypes] = useState<ApiRevenueType[]>([])
  const [allLeadership, setAllLeadership] = useState<ApiLeadership[]>([])

  const propertyChangedByUser = useRef(false)

  // Brand dropdown comes from /api/brands/parents; if that call fails, fall back
  // to the top-level entries of the full brand list.
  const topBrands = parentBrands ?? allBrands.filter(b => parentOf(b) === null)
  // Brand hierarchy can run more than one level deep (e.g. IHG -> InterContinental
  // -> Crowne Plaza), so the Sub-brand list walks every descendant of the chosen
  // top-level brand, not just its direct children - otherwise deeper brands are
  // never selectable.
  const subBrands = brandId === '' ? [] : collectDescendantBrands(allBrands, Number(brandId))

  // ── Fetch helpers ─────────────────────────────────────────────────────────
  const fetchProperties = useCallback(async (brand: string, subBrand: string) => {
    if (!brand) { setAllProperties([]); return }
    setPropertiesLoading(true)
    try {
      const token = getToken()
      const subBrandSegment = subBrand === '' ? '0' : subBrand
      const res = await fetch(
        `${API_BASE}/api/booking/brands/${brand}/sub-brands/${subBrandSegment}/properties`,
        { headers: token ? { Authorization: `Bearer ${token}` } : {} },
      )
      if (!res.ok) { setAllProperties([]); return }
      const data = await res.json()
      const raw = Array.isArray(data) ? data : (data.properties ?? data.brand_properties ?? data.data ?? [])
      setAllProperties(Array.isArray(raw) ? raw : [])
    } catch { setAllProperties([]) } finally { setPropertiesLoading(false) }
  }, [])

  useEffect(() => {
    let cancelled = false
    setBrandsLoading(true)
    setAssociatesLoading(true)

    const token = getToken()
    const headers: HeadersInit = token ? { Authorization: `Bearer ${token}` } : {}
    // ttlMs=0: still de-dupes genuinely concurrent calls, but never serves data
    // from a previous mount — a brand/company/etc. created elsewhere just before
    // opening this form must show up in these dropdowns immediately.
    const get = (url: string) =>
      cachedFetch(url, () => fetch(url, { headers }).then(r => r.json()), 0)
    const brandsUrl = `${API_BASE}/api/brands?per_page=7000&sort_by=title&sort_dir=asc`

    const refUrls = [
      brandsUrl,
      `${API_BASE}/api/countries?per_page=1000`,
      `${API_BASE}/api/users?role=associate&per_page=1000`,
      `${API_BASE}/api/currencies?per_page=1000&sort_by=currency_code&sort_dir=asc`,
      `${API_BASE}/api/companies?per_page=1000`,
      `${API_BASE}/api/revenue-types?per_page=1000`,
      `${API_BASE}/api/leaderships?per_page=1000`,
    ]
    const refPromises = refUrls.map(url =>
      url === brandsUrl
        ? cachedFetch(`${url}#all-pages`, () => fetchAllPages(url, headers, 'brands', 'data'), 0)
        : get(url),
    )
    const parentsPromise = fetch(`${API_BASE}/api/brands/parents`, { headers })
      .then(r => (r.ok ? r.json() : null))
      .catch(() => null)
    const allPromises = isEdit
      ? refPromises
      : [...refPromises, get(`${API_BASE}/api/events`)]

    Promise.all([parentsPromise, ...allPromises])
      .then(([parents, brands, countries, associates, currencies, companies, revenueTypes, leaderships]) => {
        if (cancelled) return
        setAllBrands(toRefList<ApiBrand>(brands, 'brands', 'data'))
        setParentBrands(
          parents
            ? toRefList<ApiBrand>(parents, 'brands', 'parents', 'data')
                .slice()
                .sort((a, b) => (a.title || a.name).localeCompare(b.title || b.name))
            : null,
        )
        setAllCountries(toRefList<ApiCountry>(countries, 'countries', 'data'))
        setAllAssociates(toRefList<ApiAssociate>(associates, 'users', 'data'))
        setAllCurrencies(toRefList<ApiCurrency>(currencies, 'currencies', 'data'))
        setAllCompanies(
          toRefList<ApiCompany>(companies, 'companies', 'data')
            .slice()
            .sort((a, b) => a.title.localeCompare(b.title))
        )
        setAllRevenueTypes(
          toRefList<ApiRevenueType>(revenueTypes, 'revenue_types', 'data')
            .slice()
            .sort(compareBookItems)
        )
        setAllLeadership(toRefList<ApiLeadership>(leaderships, 'leaderships', 'data'))
      })
      .finally(() => {
        if (cancelled) return
        setBrandsLoading(false)
        setAssociatesLoading(false)
      })

    if (!isEdit) {
      get(`${API_BASE}/api/events`).then(events => {
        if (cancelled) return
        const list: ApiBooking[] = toRefList<ApiBooking>(events, 'events', 'data')
        const maxId = list.reduce((m, b) => (b.id > m ? b.id : m), 0)
        setNextId(maxId + 1)
      }).catch(() => {})
    }

    return () => { cancelled = true }
  }, [isEdit])

  useEffect(() => {
    if (allLeadership.length === 0) return
    const defaultVal = String(allLeadership[0].id)
    setAssociateItems(prev => prev.map(item => ({
      ...item,
      gs_leadership: item.gs_leadership || defaultVal,
    })))
  }, [allLeadership])

  useEffect(() => {
    if (currency || allCurrencies.length === 0) return
    const usd = allCurrencies.find(c => c.currency_code?.toUpperCase() === 'USD')
    if (usd) setCurrency(String(usd.id))
  }, [allCurrencies, currency])

  useEffect(() => {
    if (brandId) fetchProperties(brandId, subBrandId)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchProperties])

  useEffect(() => {
    if (brandPropertyId === '') {
      if (!propertyChangedByUser.current) return
      setAddress1(''); setAddress2(''); setCity('')
      setAddrState(''); setZipCode(''); setCountryId('')
      return
    }
    const prop = allProperties.find(p => String(p.id) === brandPropertyId)
    if (prop) {
      setAddress1(prop.address_1 ?? '')
      setAddress2(prop.address_2 ?? '')
      setCity(prop.city ?? '')
      setAddrState(prop.state ?? '')
      setZipCode(prop.zip_code ?? '')
      setCountryId(prop.country_id?.toString() ?? '')
    }
  }, [brandPropertyId, allProperties])

  // ── Cascade handlers ──────────────────────────────────────────────────────
  function handleBrandChange(value: string) {
    setBrandId(value); setSubBrandId('')
    propertyChangedByUser.current = true
    setBrandPropertyId('')
    setAddress1(''); setAddress2(''); setCity('')
    setAddrState(''); setZipCode(''); setCountryId('')
    fetchProperties(value, '')
  }

  function handleSubBrandChange(value: string) {
    setSubBrandId(value)
    propertyChangedByUser.current = true
    setBrandPropertyId('')
    setAddress1(''); setAddress2(''); setCity('')
    setAddrState(''); setZipCode(''); setCountryId('')
    fetchProperties(brandId, value)
  }

  function handlePropertyChange(value: string) {
    propertyChangedByUser.current = true
    setBrandPropertyId(value)
  }

  // ── Booking items helpers ─────────────────────────────────────────────────
  function addItem() { setBookingItems(prev => [...prev, newItem()]) }
  function removeItem(key: string) { setBookingItems(prev => prev.filter(it => it._key !== key)) }
  function updateItem(key: string, field: keyof Omit<BookingItem, '_key'>, value: string) {
    setBookingItems(prev => prev.map(it => it._key === key ? { ...it, [field]: value } : it))
  }

  // ── Associate helpers ─────────────────────────────────────────────────────
  function addAssociate() {
    const defaultLeadership = allLeadership[0]?.id?.toString() ?? ''
    setAssociateItems(prev => [...prev, { ...newAssociate(), gs_leadership: defaultLeadership }])
  }
  function removeAssociate(key: string) { setAssociateItems(prev => prev.filter(it => it._key !== key)) }
  function updateAssociate(key: string, field: keyof Omit<AssociateItem, '_key'>, value: string) {
    setAssociateItems(prev => prev.map(it => it._key === key ? { ...it, [field]: value } : it))
  }

  // ── Document helpers ──────────────────────────────────────────────────────
  function handleDeleteDocument(doc: ApiEventDocument) {
    setDeletedDocIds(prev => [...prev, doc.id])
    setExistingDocuments(prev => prev.filter(d => d.id !== doc.id))
  }

  // ── File upload helpers ───────────────────────────────────────────────────
  function handleFiles(incoming: FileList | null) {
    if (!incoming) return
    const next = Array.from(incoming)
    const prev = uploadedFilesRef.current
    const combined = [
      ...prev,
      ...next.filter(f => !prev.some(p => p.name === f.name && p.size === f.size)),
    ]
    let result: File[]
    if (combined.length > MAX_FILES) {
      setFileError(`Maximum ${MAX_FILES} files allowed. Only the first ${MAX_FILES} were added.`)
      result = combined.slice(0, MAX_FILES)
    } else {
      setFileError(null)
      result = combined
    }
    uploadedFilesRef.current = result
    setUploadedFiles(result)
  }

  function removeFile(index: number) {
    setFileError(null)
    const result = uploadedFilesRef.current.filter((_, i) => i !== index)
    uploadedFilesRef.current = result
    setUploadedFiles(result)
  }

  function onDrop(e: React.DragEvent) {
    e.preventDefault()
    setIsDragging(false)
    handleFiles(e.dataTransfer.files)
  }

  // ── Per-step validation ───────────────────────────────────────────────────
  // Shared by the "Next" button (validates the step being left) and by submit
  // (validates every step so the error can be shown on the step it belongs to).
  function validateStep(i: number): string | null {
    if (i === 1) {
      const missing: string[] = []
      if (!brandId)         missing.push('Brand')
      if (!brandPropertyId) missing.push('Property')
      if (missing.length > 0) return `Please fill in required fields: ${missing.join(', ')}.`
    }
    if (i === 2) {
      setSalesPhoneTouched(true)
      setSalesEmailTouched(true)
      setAccountantPhoneTouched(true)
      setAccountantEmailTouched(true)
      setCcEmailsTouched(true)
      setMailAdvInvoiceTouched(true)
      const missing: string[] = []
      if (!currency)                missing.push('Currency')
      if (!company)                 missing.push('Company')
      if (!programTerm)             missing.push('Program Term')
      if (!programStartDate)        missing.push('Start Date')
      if (!programEndDate)          missing.push('End Date')
      if (!salesContact.trim())     missing.push('Sales Contact Name')
      if (!salesPhone.trim())       missing.push('Sales Phone')
      else if (!isValidPhone(salesPhone)) missing.push('Sales Phone (invalid format)')
      if (!salesEmail.trim())       missing.push('Sales Email')
      else if (!isValidEmail(salesEmail)) missing.push('Sales Email (invalid format)')
      if (!accountant.trim())       missing.push('Accountant Name')
      if (!accountantPhone.trim())  missing.push('Accountant Phone')
      else if (!isValidPhone(accountantPhone)) missing.push('Accountant Phone (invalid format)')
      if (!accountantEmail.trim())  missing.push('Accountant Email')
      else if (!isValidEmail(accountantEmail)) missing.push('Accountant Email (invalid format)')
      if (!isValidEmailList(ccEmails)) missing.push('CC Emails (invalid format)')
      if (mailAdvInvoice === '')    missing.push('Mail Advance Invoice')
      if (missing.length > 0) return `Please fill in required fields: ${missing.join(', ')}.`
    }
    if (i === 3) {
      if (placementFee === '') return 'Please fill in required fields: Placement Fee.'
      if (!isValidPercent(placementFee)) return `Placement Fee: ${PERCENT_ERROR_MESSAGE}.`
      if (bookingItems.some(it => !it.book_item)) {
        return 'Please select a Book Item for every booking item row, or remove the empty row.'
      }
    }
    if (i === 4) {
      const associateIds = associateItems.map(it => it.associate_id).filter(Boolean)
      if (associateIds.length !== new Set(associateIds).size) return 'Each associate can only be selected once.'
      const total = associateItems.reduce((s, it) => s + (Number(it.associate_split) || 0), 0)
      if (Math.abs(total - 100) >= 0.01) return 'Associate split must total exactly 100% before proceeding.'
    }
    if (i === 5) {
      if (!isEdit && uploadedFilesRef.current.length === 0) return 'Please upload at least one document before submitting.'
    }
    return null
  }

  // ── Submit ────────────────────────────────────────────────────────────────
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)

    for (let i = 0; i < STEPS.length; i++) {
      const stepError = validateStep(i)
      if (stepError) {
        setStep(i)
        setError(stepError)
        return
      }
    }

    setLoading(true)
    const body = {
      title,
      booking_date: bookingDate || null,
      brand_id: brandId === '' ? null : Number(brandId),
      ...(subBrandId !== '' && Number(subBrandId) !== 0 ? { sub_brand_id: Number(subBrandId) } : {}),
      property_id: brandPropertyId === '' ? null : Number(brandPropertyId),
      address_1: address1 || null, address_2: address2 || null,
      city: city || null, state: addrState || null,
      zip_code: zipCode || null, country_id: countryId === '' ? null : Number(countryId),
      currency_id: currency || null, company_id: company || null,
      program_name: title || null, program_term: programTerm || null,
      start_date: programStartDate || null, end_date: programEndDate || null,
      sales_contact: salesContact || null, sales_phone: salesPhone || null,
      sales_email: salesEmail || null, accountant: accountant || null,
      accountant_phone: accountantPhone || null, accountant_email: accountantEmail || null,
      associate_comments: associateComments || null,
      cc_email: ccEmails || null, advance_invoice: mailAdvInvoice || null,
      placement_fee: placementFee || null,
      ...(isEdit && deletedDocIds.length > 0 ? { deleted_document_ids: deletedDocIds } : {}),
      booking_items: bookingItems
        .filter(it => it.book_item)
        .map(({ _key, ...rest }) => rest),
      associate_items: associateItems
        .filter(it => it.associate_id)
        .map(({ _key, ...rest }) => rest),
    }

    try {
      const token = getToken()
      const url = isEdit ? `${API_BASE}/api/events/${booking!.id}` : `${API_BASE}/api/events`
      const authHeader: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {}

      const filesToUpload = uploadedFilesRef.current
      let fetchBody: BodyInit
      let fetchHeaders: Record<string, string> = authHeader
      if (filesToUpload.length > 0) {
        const fd = new FormData()
        fd.append('data', JSON.stringify(body))
        filesToUpload.forEach(f => fd.append('file[]', f))
        fetchBody = fd
      } else {
        fetchBody = JSON.stringify(body)
        fetchHeaders = { ...authHeader, 'Content-Type': 'application/json' }
      }

      const res = await fetch(url, { method: isEdit ? 'PUT' : 'POST', headers: fetchHeaders, body: fetchBody })

      const data = await res.json()
      if (!res.ok) { setError(data?.message ?? `Failed to ${isEdit ? 'update' : 'create'} booking.`); return }
      onSuccess(data.event ?? data)
    } catch { setError('Unable to reach the server. Please try again.') }
    finally { setLoading(false) }
  }

  // ── Step renderers ────────────────────────────────────────────────────────
  function StepBasicInfo() {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className={label}>Booking ID</label>
            <Field icon={Hash}>
              <input
                type="text" readOnly
                value={isEdit ? `${booking!.id}` : nextId === null ? '' : `${nextId}`}
                placeholder={nextId === null && !isEdit ? 'Loading…' : ''}
                className={input + ' cursor-default text-slate-400 bg-slate-50'}
              />
            </Field>
          </div>
          <div>
            <label className={label}>Booking Date</label>
            <Field icon={Calendar}>
              <input type="date" value={bookingDate} readOnly disabled className={disabledInput} />
            </Field>
          </div>
        </div>

        <div>
          <Req>Booking Title</Req>
          <Field icon={Tag}>
            <input data-testid="booking-title" required type="text" value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder="e.g. Annual Brand Summit 2025" className={input} />
          </Field>
        </div>

      </div>
    )
  }

  function StepBrandDetails() {
    const selectedCountry = allCountries.find(c => c.id === Number(countryId))
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <Req>Brand</Req>
            <Field icon={Building2}>
              <select data-testid="booking-brand_id" value={brandId} onChange={e => handleBrandChange(e.target.value)}
                required
                disabled={brandsLoading}
                className={clsx(select, brandsLoading && 'opacity-60 cursor-not-allowed')}>
                <option value="">— Select a brand —</option>
                {topBrands.map(b => <option key={b.id} value={String(b.id)}>{b.title || b.name}</option>)}
              </select>
            </Field>
          </div>
          <div>
            <label className={label}>Sub-brand</label>
            <Field icon={GitBranch}>
              <select data-testid="booking-sub_brand_id" value={subBrandId} onChange={e => handleSubBrandChange(e.target.value)}
                disabled={brandsLoading || brandId === ''}
                className={clsx(select, (brandsLoading || brandId === '') && 'opacity-60 cursor-not-allowed')}>
                <option value="">
                  {brandId === '' ? '— Select a brand first —' : subBrands.length === 0 ? '— No sub-brands —' : '— Select a sub-brand —'}
                </option>
                {subBrands.map(b => (
                  <option key={b.id} value={String(b.id)}>
                    {'  '.repeat(b.depth)}{b.title || b.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        </div>

        <div>
          <Req>Property</Req>
          <Field icon={Building2}>
            <select
              data-testid="booking-property_id"
              key={propertiesLoading ? `props-loading-${brandId}` : `props-ready-${brandId}`}
              value={brandPropertyId} onChange={e => handlePropertyChange(e.target.value)}
              required
              disabled={propertiesLoading || brandId === ''}
              className={clsx(select, (propertiesLoading || brandId === '') && 'opacity-60 cursor-not-allowed')}>
              <option value="">
                {brandId === '' ? '— Select a brand first —' : propertiesLoading ? 'Loading…' : allProperties.length === 0 ? '— No properties found —' : '— Select a property —'}
              </option>
              {allProperties.map(p => <option key={p.id} value={String(p.id)}>{p.title}</option>)}
            </select>
          </Field>
        </div>

        {/* Address — auto-filled, read-only */}
        {(address1 || address2 || city || addrState || zipCode || countryId) ? (
          <div className="rounded-xl border border-slate-100 bg-slate-50 p-4 space-y-3">
            <p className={groupTitle}>Property Address (auto-filled)</p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={label}>Address 1</label>
                <input type="text" value={address1} disabled placeholder="—" className={disabledInput} />
              </div>
              <div>
                <label className={label}>Address 2</label>
                <input type="text" value={address2} disabled placeholder="—" className={disabledInput} />
              </div>
              <div>
                <label className={label}>City</label>
                <input type="text" value={city} disabled placeholder="—" className={disabledInput} />
              </div>
              <div>
                <label className={label}>State</label>
                <input type="text" value={addrState} disabled placeholder="—" className={disabledInput} />
              </div>
              <div>
                <label className={label}>Zip Code</label>
                <input type="text" value={zipCode} disabled placeholder="—" className={disabledInput} />
              </div>
              <div>
                <label className={label}>Country</label>
                <input type="text" value={selectedCountry?.country_name ?? ''} disabled placeholder="—" className={disabledInput} />
              </div>
            </div>
          </div>
        ) : brandPropertyId ? (
          <p className="text-[12px] text-slate-400 italic px-1">No address on file for this property.</p>
        ) : null}
      </div>
    )
  }

  function StepBookingDetails() {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <Req>Currency</Req>
            <Field icon={DollarSign}>
              <select
                data-testid="booking-currency_id"
                key={allCurrencies.length > 0 ? `cur-ready` : `cur-loading`}
                value={currency} onChange={e => setCurrency(e.target.value)} required className={select}>
                <option value="">— Select —</option>
                {allCurrencies.map(c => (
                  <option key={c.id} value={String(c.id)}>{c.currency_name}, {c.currency_code}</option>
                ))}
              </select>
            </Field>
          </div>
          <div>
            <Req>Company</Req>
            <Field icon={Briefcase}>
              <select
                data-testid="booking-company_id"
                key={allCompanies.length > 0 ? `co-ready` : `co-loading`}
                value={company} onChange={e => setCompany(e.target.value)} required className={select}>
                <option value="">— Select —</option>
                {allCompanies.map(c => (
                  <option key={c.id} value={String(c.id)}>{c.title}</option>
                ))}
              </select>
            </Field>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className={label}>Program Name</label>
            <Field icon={Tag}>
              <input data-testid="booking-program_name" type="text" value={title}
                onChange={e => setTitle(e.target.value)}
                placeholder="Program name" className={input} />
            </Field>
          </div>
          <div>
            <Req>Program Term</Req>
            <Field icon={Calendar}>
              <select data-testid="booking-program_term" value={programTerm} onChange={e => setProgramTerm(e.target.value)} required className={select}>
                <option value="">— Select term —</option>
                {PROGRAM_TERMS.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </Field>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <Req>Start Date</Req>
            <DatePicker
              testId="booking-start_date"
              value={programStartDate}
              onChange={setProgramStartDate}
              required
              placeholder="Select start date"
            />
          </div>
          <div>
            <Req>End Date</Req>
            <DatePicker
              testId="booking-end_date"
              value={programEndDate}
              onChange={setProgramEndDate}
              required
              minDate={programStartDate}
              placeholder="Select end date"
            />
          </div>
        </div>

        {/* Sales */}
        <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-4 space-y-3">
          <p className={groupTitle}>Sales Contact</p>
          <div>
            <Req>Name</Req>
            <Field icon={User}>
              <input data-testid="booking-sales_contact" type="text" value={salesContact} onChange={e => setSalesContact(e.target.value)}
                required placeholder="Full name" className={input} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Req>Phone</Req>
              <Field icon={Phone}>
                <input data-testid="booking-sales_phone" type="tel" value={salesPhone} onChange={e => setSalesPhone(formatPhoneInput(e.target.value))}
                  onBlur={() => setSalesPhoneTouched(true)}
                  required maxLength={20} placeholder="+1 000 000 0000"
                  className={clsx(input, salesPhoneTouched && !isValidPhone(salesPhone) && 'border-red-300 focus:border-red-400 focus:ring-red-100')} />
              </Field>
              {salesPhoneTouched && !isValidPhone(salesPhone) && (
                <p className="mt-1 text-[11px] text-red-500">{PHONE_ERROR_MESSAGE}</p>
              )}
            </div>
            <div>
              <Req>Email</Req>
              <Field icon={Mail}>
                <input data-testid="booking-sales_email" type="email" value={salesEmail} onChange={e => setSalesEmail(e.target.value)}
                  onBlur={() => setSalesEmailTouched(true)}
                  required placeholder="sales@example.com"
                  className={clsx(input, salesEmailTouched && !isValidEmail(salesEmail) && 'border-red-300 focus:border-red-400 focus:ring-red-100')} />
              </Field>
              {salesEmailTouched && !isValidEmail(salesEmail) && (
                <p className="mt-1 text-[11px] text-red-500">{EMAIL_ERROR_MESSAGE}</p>
              )}
            </div>
          </div>
        </div>

        {/* Accountant */}
        <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-4 space-y-3">
          <p className={groupTitle}>Accountant</p>
          <div>
            <Req>Name</Req>
            <Field icon={User}>
              <input data-testid="booking-accountant_contact" type="text" value={accountant} onChange={e => setAccountant(e.target.value)}
                required placeholder="Full name" className={input} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Req>Phone</Req>
              <Field icon={Phone}>
                <input data-testid="booking-accountant_phone" type="tel" value={accountantPhone} onChange={e => setAccountantPhone(formatPhoneInput(e.target.value))}
                  onBlur={() => setAccountantPhoneTouched(true)}
                  required maxLength={20} placeholder="+1 000 000 0000"
                  className={clsx(input, accountantPhoneTouched && !isValidPhone(accountantPhone) && 'border-red-300 focus:border-red-400 focus:ring-red-100')} />
              </Field>
              {accountantPhoneTouched && !isValidPhone(accountantPhone) && (
                <p className="mt-1 text-[11px] text-red-500">{PHONE_ERROR_MESSAGE}</p>
              )}
            </div>
            <div>
              <Req>Email</Req>
              <Field icon={Mail}>
                <input data-testid="booking-accountant_email" type="email" value={accountantEmail} onChange={e => setAccountantEmail(e.target.value)}
                  onBlur={() => setAccountantEmailTouched(true)}
                  required placeholder="accountant@example.com"
                  className={clsx(input, accountantEmailTouched && !isValidEmail(accountantEmail) && 'border-red-300 focus:border-red-400 focus:ring-red-100')} />
              </Field>
              {accountantEmailTouched && !isValidEmail(accountantEmail) && (
                <p className="mt-1 text-[11px] text-red-500">{EMAIL_ERROR_MESSAGE}</p>
              )}
            </div>
          </div>
        </div>

        <div>
          <label className={label}>Associate Comments</label>
          <div className="relative">
            <MessageSquare size={13} className="absolute left-3 top-3 text-slate-400 pointer-events-none" />
            <textarea data-testid="booking-associate_comments" value={associateComments} onChange={e => setAssociateComments(e.target.value)}
              placeholder="Internal notes or associate comments…" rows={3} maxLength={1000}
              className="w-full pl-9 pr-3 pt-2.5 pb-2 text-[13px] border border-slate-200 rounded-lg bg-white focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all resize-none placeholder:text-slate-300" />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className={label}>CC Emails</label>
            <Field icon={AtSign}>
              <input data-testid="booking-cc_email" type="text" value={ccEmails} onChange={e => setCcEmails(e.target.value)}
                onBlur={() => setCcEmailsTouched(true)}
                maxLength={500} placeholder="email1, email2…"
                className={clsx(input, ccEmailsTouched && !isValidEmailList(ccEmails) && 'border-red-300 focus:border-red-400 focus:ring-red-100')} />
            </Field>
            {ccEmailsTouched && !isValidEmailList(ccEmails) && (
              <p className="mt-1 text-[11px] text-red-500">{EMAIL_LIST_ERROR_MESSAGE}</p>
            )}
          </div>
          <div>
            <Req>Mail Adv Invoice</Req>
            <Field icon={Mail}>
              <select data-testid="booking-advance_invoice" value={mailAdvInvoice}
                onChange={e => setMailAdvInvoice(e.target.value)}
                onBlur={() => setMailAdvInvoiceTouched(true)}
                required
                className={clsx(
                  select,
                  'bg-yellow-100 border-yellow-200 focus:border-yellow-300 focus:ring-yellow-100',
                  mailAdvInvoiceTouched && mailAdvInvoice === '' && 'border-red-300 focus:border-red-400 focus:ring-red-100'
                )}>
                <option value="">— Select —</option>
                <option value="true">Yes</option>
                <option value="false">No</option>
              </select>
            </Field>
            {mailAdvInvoiceTouched && mailAdvInvoice === '' && (
              <p className="mt-1 text-[11px] text-red-500">Mail Advance Invoice is required</p>
            )}
          </div>
        </div>
      </div>
    )
  }

  function StepRevenueDetails() {
    const colHdr = 'text-[10px] font-bold text-slate-500 uppercase tracking-wider'
    const cellInput = 'w-full px-2 h-9 text-[13px] border border-slate-200 rounded-lg bg-white focus:border-blue-400 focus:outline-none focus:ring-1 focus:ring-blue-100 transition-all placeholder:text-slate-300'
    const cellInputMoney = 'w-full pl-5 pr-2 h-9 text-[13px] border border-slate-200 rounded-lg bg-white focus:border-blue-400 focus:outline-none focus:ring-1 focus:ring-blue-100 transition-all placeholder:text-slate-300'
    const cellSelect = 'w-full px-2 h-9 text-[13px] border border-slate-200 rounded-lg bg-white focus:border-blue-400 focus:outline-none focus:ring-1 focus:ring-blue-100 transition-all appearance-none'

    return (
      <div className="space-y-5">
        {/* Placement Fee */}
        <div>
          <Req>Placement Fee</Req>
          <Field icon={Percent}>
            <PercentInput
              data-testid="booking-placement_fee"
              value={String(placementFee)}
              onChange={setPlacementFee}
              required placeholder="e.g. 15"
              className={clsx(input, !isValidPercent(placementFee) && 'border-red-300 focus:border-red-400 focus:ring-red-100')}
            />
          </Field>
          {!isValidPercent(placementFee) && (
            <p className="mt-1 text-[11px] text-red-500">{PERCENT_ERROR_MESSAGE}</p>
          )}
        </div>

        {/* Booking Items */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Booking Items</span>
            <button
              type="button"
              data-testid="booking-add-item"
              onClick={addItem}
              className="flex items-center gap-1.5 px-3 h-7 text-[12px] font-semibold text-blue-600 border border-blue-200 rounded-lg bg-blue-50 hover:bg-blue-100 transition-all"
            >
              <Plus size={12} strokeWidth={2.5} /> Add Item
            </button>
          </div>

          {/* Table header */}
          <div className="grid grid-cols-[2fr_1fr_1fr_1fr_auto] gap-2 px-1 mb-1.5">
            <span className={colHdr}>Book Item</span>
            <span className={colHdr}>Qty</span>
            <span className={colHdr}>Contracted Rate</span>
            <span className={colHdr}>Comm. Rate</span>
            <span className="w-7" />
          </div>

          {/* Rows */}
          <div className="space-y-2">
            {bookingItems.map((item) => (
              <div key={item._key} className="grid grid-cols-[2fr_1fr_1fr_1fr_auto] gap-2 items-center bg-slate-50 border border-slate-100 rounded-xl px-3 py-2.5">
                <select
                  data-testid={`booking-item-${item._key}-book_item`}
                  value={item.book_item}
                  onChange={e => updateItem(item._key, 'book_item', e.target.value)}
                  className={cellSelect}
                >
                  <option value="">— Select —</option>
                  {allRevenueTypes.map(t => <option key={t.id} value={t.id}>{t.title}</option>)}
                </select>

                <input
                  data-testid={`booking-item-${item._key}-quantity`}
                  type="number" min={0}
                  value={item.quantity}
                  onChange={e => updateItem(item._key, 'quantity', e.target.value)}
                  placeholder="0"
                  className={cellInput}
                />

                <div className="relative">
                  <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[12px] text-slate-400 pointer-events-none">$</span>
                  <MoneyInput
                    data-testid={`booking-item-${item._key}-contracted_rate`}
                    value={item.contracted_rate}
                    onChange={v => updateItem(item._key, 'contracted_rate', v)}
                    placeholder="0.00"
                    className={cellInputMoney}
                  />
                </div>

                <div className="relative">
                  <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[12px] text-slate-400 pointer-events-none">$</span>
                  <MoneyInput
                    data-testid={`booking-item-${item._key}-commissionable_rate`}
                    value={item.commissionable_rate}
                    onChange={v => updateItem(item._key, 'commissionable_rate', v)}
                    placeholder="0.00"
                    className={cellInputMoney}
                  />
                </div>

                <button
                  type="button"
                  data-testid={`booking-item-${item._key}-remove`}
                  onClick={() => removeItem(item._key)}
                  disabled={bookingItems.length === 1}
                  className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 transition-all disabled:opacity-30 disabled:cursor-not-allowed"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
          </div>

          {/* Totals row */}
          {bookingItems.length > 0 && (
            <div className="grid grid-cols-[2fr_1fr_1fr_1fr_auto] gap-2 px-4 pt-3 mt-1 border-t border-slate-100">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Total</span>
              <span className="text-[13px] font-semibold text-slate-700 px-2">
                {bookingItems.reduce((s, it) => s + (Number(it.quantity) || 0), 0) || '—'}
              </span>
              <span className="text-[13px] font-semibold text-slate-700 px-2">
                {bookingItems.some(it => it.contracted_rate)
                  ? bookingItems.reduce((s, it) => s + (Number(it.contracted_rate) || 0), 0).toFixed(2)
                  : '—'}
              </span>
              <span className="text-[13px] font-semibold text-slate-700 px-2">
                {bookingItems.some(it => it.commissionable_rate)
                  ? bookingItems.reduce((s, it) => s + (Number(it.commissionable_rate) || 0), 0).toFixed(2)
                  : '—'}
              </span>
              <span className="w-7" />
            </div>
          )}
        </div>
      </div>
    )
  }

  function StepAssociateInfo() {
    const cellInput = 'w-full px-2 h-9 text-[13px] border border-slate-200 rounded-lg bg-white focus:border-blue-400 focus:outline-none focus:ring-1 focus:ring-blue-100 transition-all placeholder:text-slate-300'
    const colHdr = 'text-[10px] font-bold text-slate-500 uppercase tracking-wider'

    return (
      <div className="space-y-4">
        {/* Header row */}
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Associate List</span>
          <button
            type="button"
            data-testid="booking-add-associate"
            onClick={addAssociate}
            className="flex items-center gap-1.5 px-3 h-7 text-[12px] font-semibold text-blue-600 border border-blue-200 rounded-lg bg-blue-50 hover:bg-blue-100 transition-all"
          >
            <Plus size={12} strokeWidth={2.5} /> Add New Associate
          </button>
        </div>

        {/* Column headers */}
        <div className="grid grid-cols-[2fr_1fr_1fr_auto] gap-2 px-1">
          <span className={colHdr}>Associate</span>
          <span className={colHdr}>Split (%)</span>
          <span className={colHdr}>GS Leadership</span>
          <span className="w-7" />
        </div>

        {/* Rows */}
        <div className="space-y-2">
          {associateItems.map((item) => (
            <div
              key={item._key}
              className="grid grid-cols-[2fr_1fr_1fr_auto] gap-2 items-center bg-slate-50 border border-slate-100 rounded-xl px-3 py-2.5"
            >
              {/* Associate dropdown */}
              <div className="relative">
                <User size={13} className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <select
                  data-testid={`booking-associate-${item._key}-associate_id`}
                  value={item.associate_id}
                  onChange={e => updateAssociate(item._key, 'associate_id', e.target.value)}
                  disabled={associatesLoading}
                  className={clsx(
                    'w-full pl-7 pr-2 h-9 text-[13px] border border-slate-200 rounded-lg bg-white focus:border-blue-400 focus:outline-none focus:ring-1 focus:ring-blue-100 transition-all appearance-none',
                    associatesLoading && 'opacity-60 cursor-not-allowed',
                  )}
                >
                  <option value="">{associatesLoading ? 'Loading…' : '— Select associate —'}</option>
                  {allAssociates
                    .filter(a => String(a.id) === item.associate_id
                      || !associateItems.some(other => other._key !== item._key && other.associate_id === String(a.id)))
                    .map(a => (
                      <option key={a.id} value={String(a.id)}>
                        {a.first_name } {a.last_name}
                      </option>
                    ))}
                </select>
              </div>

              {/* Split */}
              <input
                data-testid={`booking-associate-${item._key}-associate_split`}
                type="number"
                min={0}
                max={100}
                step="0.01"
                value={item.associate_split}
                onChange={e => updateAssociate(item._key, 'associate_split', e.target.value)}
                placeholder="0.00"
                className={cellInput}
              />

              {/* GS Leadership */}
              <select
                data-testid={`booking-associate-${item._key}-gs_leadership`}
                value={item.gs_leadership}
                onChange={e => updateAssociate(item._key, 'gs_leadership', e.target.value)}
                className={cellInput}
              >
                <option value="">— Select —</option>
                {allLeadership.map(l => (
                  <option key={l.id} value={String(l.id)}>{l.title}</option>
                ))}
              </select>

              {/* Remove */}
              <button
                type="button"
                data-testid={`booking-associate-${item._key}-remove`}
                onClick={() => removeAssociate(item._key)}
                disabled={associateItems.length === 1}
                className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 transition-all disabled:opacity-30 disabled:cursor-not-allowed"
              >
                <Trash2 size={13} />
              </button>
            </div>
          ))}
        </div>

        {/* Split total indicator */}
        {associateItems.length > 0 && (
          <div className="flex items-center gap-2 px-3 pt-2 border-t border-slate-100">
            <span className="text-[11px] text-slate-500 uppercase tracking-wider font-semibold">Total Split</span>
            {(() => {
              const total = associateItems.reduce((s, it) => s + (Number(it.associate_split) || 0), 0)
              const over = total > 100
              const exact = Math.abs(total - 100) < 0.01
              const under = total > 0 && !exact && !over
              return (
                <span className={clsx(
                  'text-[13px] font-bold',
                  exact ? 'text-emerald-600' : (over || under) ? 'text-red-500' : 'text-slate-600',
                )}>
                  {total > 0 ? `${total.toFixed(2)}%` : '—'}
                  {over && <span className="ml-1.5 text-[11px] font-medium text-red-400">exceeds 100%</span>}
                  {under && <span className="ml-1.5 text-[11px] font-medium text-red-400">must equal 100%</span>}
                  {exact && <span className="ml-1.5 text-[11px] font-medium text-emerald-500">✓</span>}
                </span>
              )
            })()}
          </div>
        )}
      </div>
    )
  }

  function StepUploadDocuments() {
    const canAdd = uploadedFiles.length < MAX_FILES

    function fileTypeStyle(name: string): { bg: string; text: string; label: string } {
      const ext = name.split('.').pop()?.toLowerCase() ?? ''
      if (ext === 'pdf') return { bg: 'bg-red-50', text: 'text-red-600', label: 'PDF' }
      if (['doc', 'docx'].includes(ext)) return { bg: 'bg-blue-50', text: 'text-blue-600', label: 'DOC' }
      if (['xls', 'xlsx', 'csv'].includes(ext)) return { bg: 'bg-emerald-50', text: 'text-emerald-600', label: ext.toUpperCase() }
      if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg'].includes(ext)) return { bg: 'bg-purple-50', text: 'text-purple-600', label: 'IMG' }
      if (['ppt', 'pptx'].includes(ext)) return { bg: 'bg-orange-50', text: 'text-orange-600', label: 'PPT' }
      return { bg: 'bg-slate-100', text: 'text-slate-500', label: ext.toUpperCase() || 'FILE' }
    }

    function formatSize(bytes: number) {
      if (bytes < 1024) return `${bytes} B`
      if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
      return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    }

    return (
      <div className="space-y-4">
        {/* Existing saved documents */}
        {existingDocuments.length > 0 && (
          <div className="space-y-2">
            <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider px-1">
              Saved Documents
            </p>
            {existingDocuments.map((doc) => {
              const { bg, text, label } = fileTypeStyle(doc.filename)
              const displayName = doc.filename.replace(/^\d+_/, '')
              return (
                <div
                  key={doc.id}
                  className="flex items-center gap-3 bg-white border border-slate-100 rounded-xl px-3 py-2.5 shadow-sm"
                >
                  <div className={clsx('w-10 h-10 rounded-lg flex flex-col items-center justify-center shrink-0', bg)}>
                    <FileIcon size={14} className={text} />
                    <span className={clsx('text-[9px] font-bold leading-tight mt-0.5', text)}>{label}</span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[13px] font-medium text-slate-700 truncate">{displayName}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteDocument(doc)}
                    className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 transition-all shrink-0"
                  >
                    <X size={14} />
                  </button>
                </div>
              )
            })}
          </div>
        )}

        {/* Hidden file input */}
        <input
          data-testid="booking-file-input"
          ref={fileInputRef}
          type="file"
          multiple
          className="hidden"
          onChange={e => handleFiles(e.target.files)}
          onClick={e => { (e.target as HTMLInputElement).value = '' }}
        />

        {/* Drop zone */}
        <div
          onDragOver={e => { e.preventDefault(); setIsDragging(true) }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={onDrop}
          onClick={() => canAdd && fileInputRef.current?.click()}
          className={clsx(
            'relative flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed py-10 px-6 text-center transition-all',
            canAdd ? 'cursor-pointer' : 'cursor-not-allowed',
            isDragging
              ? 'border-blue-400 bg-blue-50'
              : canAdd
              ? 'border-slate-200 bg-slate-50 hover:border-blue-300 hover:bg-blue-50/40'
              : 'border-slate-100 bg-slate-50 opacity-60',
          )}
        >
          <div className={clsx(
            'w-12 h-12 rounded-full flex items-center justify-center transition-colors',
            isDragging ? 'bg-blue-100' : 'bg-white border border-slate-200',
          )}>
            <UploadCloud size={22} className={isDragging ? 'text-blue-500' : 'text-slate-400'} />
          </div>

          <div>
            <p className="text-[13px] font-semibold text-slate-700">
              {isDragging ? 'Drop files here' : 'Drag & drop files here'}
            </p>
            <p className="text-[12px] text-slate-400 mt-0.5">
              or{' '}
              <span className={clsx('font-semibold', canAdd ? 'text-blue-500' : 'text-slate-400')}>
                browse from your computer
              </span>
            </p>
          </div>

          <div className="flex items-center gap-2 text-[11px] text-slate-400">
            <span className={clsx(
              'px-2 py-0.5 rounded-full font-semibold',
              uploadedFiles.length >= MAX_FILES
                ? 'bg-red-100 text-red-500'
                : 'bg-slate-100 text-slate-500',
            )}>
              {uploadedFiles.length} / {MAX_FILES} files
            </span>
            <span>·</span>
            <span>PDF, DOC, XLS, PNG, JPG…</span>
          </div>
        </div>

        {/* Error */}
        {fileError && (
          <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5">
            <AlertCircle size={13} className="text-amber-500 mt-0.5 shrink-0" />
            <p className="text-[12px] text-amber-700">{fileError}</p>
          </div>
        )}

        {/* File list */}
        {uploadedFiles.length > 0 && (
          <div className="space-y-2">
            <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider px-1">
              Attached Files
            </p>
            {uploadedFiles.map((file, idx) => {
              const { bg, text, label } = fileTypeStyle(file.name)
              return (
                <div
                  key={`${file.name}-${file.size}`}
                  className="flex items-center gap-3 bg-white border border-slate-100 rounded-xl px-3 py-2.5 shadow-sm"
                >
                  {/* Type badge */}
                  <div className={clsx('w-10 h-10 rounded-lg flex flex-col items-center justify-center shrink-0', bg)}>
                    <FileIcon size={14} className={text} />
                    <span className={clsx('text-[9px] font-bold leading-tight mt-0.5', text)}>{label}</span>
                  </div>

                  {/* File info */}
                  <div className="flex-1 min-w-0">
                    <p className="text-[13px] font-medium text-slate-700 truncate">{file.name}</p>
                    <p className="text-[11px] text-slate-400">{formatSize(file.size)}</p>
                  </div>

                  {/* Remove */}
                  <button
                    type="button"
                    onClick={() => removeFile(idx)}
                    className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 transition-all shrink-0"
                  >
                    <X size={14} />
                  </button>
                </div>
              )
            })}
          </div>
        )}

        {/* Empty state hint */}
        {uploadedFiles.length === 0 && existingDocuments.length === 0 && (
          <p className="text-center text-[12px] text-slate-400">
            {isEdit ? 'No documents attached yet. You can skip this step.' : 'At least one document is required to create a booking.'}
          </p>
        )}
      </div>
    )
  }

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-0">

      {/* Step indicator */}
      <div className="mb-5">
        {/* Circles + connectors */}
        <div className="flex items-center">
          {STEPS.map((s, i) => {
            const done = i < step
            const active = i === step
            return (
              <div key={i} className="flex items-center flex-1 last:flex-none">
                <button
                  type="button"
                  title={s.label}
                  onClick={() => setStep(i)}
                  className="group relative shrink-0"
                >
                  <span className={clsx(
                    'w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-bold border-2 transition-all',
                    done ? 'bg-blue-600 border-blue-600 text-white'
                      : active ? 'bg-white border-blue-600 text-blue-600'
                      : 'bg-white border-slate-200 text-slate-400 group-hover:border-slate-300',
                  )}>
                    {done ? <Check size={11} strokeWidth={3} /> : i + 1}
                  </span>
                </button>
                {i < STEPS.length - 1 && (
                  <div className={clsx(
                    'flex-1 h-px mx-1.5 transition-colors',
                    i < step ? 'bg-blue-600' : 'bg-slate-200',
                  )} />
                )}
              </div>
            )
          })}
        </div>
        {/* Active step label */}
        <p className="mt-2 text-[12px] font-semibold text-blue-600">
          Step {step + 1} of {STEPS.length} — {STEPS[step].label}
        </p>
      </div>

      {/* Error banner */}
      {error && (
        <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 mb-4">
          <AlertCircle size={14} className="text-red-500 mt-0.5 shrink-0" />
          <p data-testid="booking-error" className="text-[13px] text-red-700 leading-snug">{error}</p>
        </div>
      )}

      {/* Step content */}
      <div className="min-h-0">
        {step === 0 && StepBasicInfo()}
        {step === 1 && StepBrandDetails()}
        {step === 2 && StepBookingDetails()}
        {step === 3 && StepRevenueDetails()}
        {step === 4 && StepAssociateInfo()}
        {step === 5 && StepUploadDocuments()}
      </div>

      {/* Navigation */}
      <div className="flex items-center justify-between pt-5 mt-5 border-t border-slate-100">
        <button
          type="button"
          data-testid="booking-cancel"
          onClick={onCancel}
          className="px-4 h-9 text-[13px] font-medium text-slate-500 hover:text-slate-700 transition-colors"
        >
          Cancel
        </button>

        <div className="flex items-center gap-2">
          {step > 0 && (
            <button
              type="button"
              data-testid="booking-back"
              onClick={() => setStep(s => s - 1)}
              className="flex items-center gap-1.5 px-4 h-9 text-[13px] font-medium text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50 transition-all"
            >
              <ChevronLeft size={14} /> Back
            </button>
          )}

          {step < STEPS.length - 1 ? (
            <button
              key="next"
              type="button"
              data-testid="booking-next"
              onClick={() => {
                const stepError = validateStep(step)
                if (stepError) {
                  setError(stepError)
                  return
                }
                setError(null)
                setStep(s => s + 1)
              }}
              className="flex items-center gap-1.5 px-5 h-9 bg-blue-600 hover:bg-blue-700 text-white text-[13px] font-semibold rounded-lg transition-all"
            >
              Next <ChevronRight size={14} />
            </button>
          ) : (
            <button
              key="submit"
              type="submit"
              data-testid="booking-submit"
              disabled={loading}
              className="flex items-center gap-2 px-6 h-9 bg-blue-600 hover:bg-blue-700 text-white text-[13px] font-semibold rounded-lg shadow-sm shadow-blue-200 transition-all disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {loading
                ? <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                : <Save size={14} />}
              {isEdit ? 'Save Changes' : 'Add Booking'}
            </button>
          )}
        </div>
      </div>
    </form>
  )
}
