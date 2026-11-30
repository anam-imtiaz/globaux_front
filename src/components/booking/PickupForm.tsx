'use client'

import React, { useCallback, useEffect, useRef, useState } from 'react'
import {
  AlertCircle, Save, Hash, Building2, DollarSign, Briefcase,
  Calendar, GitBranch, UploadCloud, X, File as FileIcon, ExternalLink,
  Phone, Mail, User, MessageSquare, AtSign, Plus, Trash2, Percent,
} from 'lucide-react'
import { API_BASE, getToken } from '@/lib/auth'
import { isValidPhone, PHONE_ERROR_MESSAGE } from '@/lib/phone'
import { isValidEmail, isValidEmailList, cleanLegacyEmailValue, EMAIL_ERROR_MESSAGE, EMAIL_LIST_ERROR_MESSAGE } from '@/lib/email'
import type { ApiBooking } from './BookingTypes'
import MoneyInput from './MoneyInput'
import PercentInput from './PercentInput'
import { isValidPercent, PERCENT_ERROR_MESSAGE } from '@/lib/percent'
import { formatMoneyDisplay } from '@/lib/money'

// ── Nested shapes returned by EventResource ───────────────────────────────────
interface NestedBrand    { id: number; title: string }
interface NestedProperty { id: number; title: string }
interface NestedCurrency { id: number; currency_code: string; currency_name: string }
interface NestedCompany  { id: number; title: string }

export interface PickupBooking extends Omit<ApiBooking, 'currency' | 'company'> {
  brand?:    NestedBrand    | null
  sub_brand?: NestedBrand   | null
  property?: NestedProperty | null
  currency?: NestedCurrency | null
  company?:  NestedCompany  | null
}

// ── API types ─────────────────────────────────────────────────────────────────
interface RawPickupItem {
  id: number
  event_id: number
  revenue_type_id: number
  quantity: string | number
  contracted_rate: string | number
  commissionable_rate: string | number
  revenue_type?: { id: number; title?: string; name?: string } | null
}

interface ApiRevenueType {
  id: number
  name?: string
  title?: string
}

// ── Editable row in the form ──────────────────────────────────────────────────
interface PickupRow {
  id: number
  revenue_type_id: number
  revenueTypeTitle: string
  quantity: string
  contracted_rate: string
  commissionable_rate: string
  orig_quantity: string
  orig_contracted_rate: string
  orig_commissionable_rate: string
}

interface NewPickupItem {
  _key: string
  book_item: string
  quantity: string
  contracted_rate: string
  commissionable_rate: string
}

let _keyCounter = 0
function newPickupItem(): NewPickupItem {
  return { _key: String(++_keyCounter), book_item: '', quantity: '', contracted_rate: '', commissionable_rate: '' }
}

const MAX_FILES = 5

// ── Style constants ───────────────────────────────────────────────────────────
const disabledInput = 'w-full pl-9 pr-3 h-10 text-[13px] border border-slate-100 rounded-lg bg-slate-50 text-slate-500 cursor-not-allowed'
const editableInput = 'w-full pl-9 pr-3 h-10 text-[13px] border border-slate-200 rounded-lg bg-white focus:border-violet-400 focus:outline-none focus:ring-1 focus:ring-violet-100 transition-all placeholder:text-slate-300'
const editableSelect = 'w-full pl-9 pr-3 h-10 text-[13px] border border-slate-200 rounded-lg bg-white focus:border-violet-400 focus:outline-none focus:ring-1 focus:ring-violet-100 transition-all appearance-none'
const lbl = 'block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1'
const subGroupTitle = 'text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-3'
const iconCls = 'absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none'
const colHdr = 'text-[10px] font-bold uppercase tracking-wider'
const readCell = 'w-full px-2 h-9 text-[12px] border border-slate-100 rounded-lg bg-slate-100 text-slate-400 cursor-not-allowed'
const editCell = 'w-full px-2 h-9 text-[13px] border border-violet-200 rounded-lg bg-white focus:border-violet-400 focus:outline-none focus:ring-1 focus:ring-violet-100 transition-all placeholder:text-slate-300'
const newSelectCell = 'w-full px-2 h-9 text-[13px] border border-slate-200 rounded-lg bg-white focus:border-violet-400 focus:outline-none focus:ring-1 focus:ring-violet-100 transition-all appearance-none'

function Field({ icon: Icon, children }: { icon: React.ElementType; children: React.ReactNode }) {
  return (
    <div className="relative">
      <Icon size={13} className={iconCls} />
      {children}
    </div>
  )
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="text-[11px] font-bold text-slate-400 uppercase tracking-widest mb-4 pb-2 border-b border-slate-100">
      {children}
    </h3>
  )
}

function fmtDate(d?: string | null) {
  if (!d) return '—'
  return new Date(d).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
}

interface Props {
  booking: PickupBooking
  onSuccess: () => void
  onCancel: () => void
}

export default function PickupForm({ booking, onSuccess, onCancel }: Props) {
  const [rows, setRows] = useState<PickupRow[]>([])
  const [newItems, setNewItems] = useState<NewPickupItem[]>([])
  const [allRevenueTypes, setAllRevenueTypes] = useState<ApiRevenueType[]>([])
  const [itemsLoading, setItemsLoading] = useState(true)
  const [itemsError, setItemsError] = useState<string | null>(null)

  const [deletedDocIds, setDeletedDocIds] = useState<number[]>([])

  const [uploadedFiles, setUploadedFiles] = useState<File[]>([])
  const [isDragging, setIsDragging] = useState(false)
  const [fileError, setFileError] = useState<string | null>(null)
  const uploadedFilesRef = useRef<File[]>([])
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // ── Editable booking detail fields ─────────────────────────────────────────
  const [startDate, setStartDate]               = useState(booking.start_date?.slice(0, 10) ?? '')
  const [endDate, setEndDate]                   = useState(booking.end_date?.slice(0, 10) ?? '')
  const [salesContact, setSalesContact]         = useState(booking.sales_contact ?? '')
  const [salesPhone, setSalesPhone]             = useState(booking.sales_phone ?? '')
  const [salesPhoneTouched, setSalesPhoneTouched] = useState(false)
  const [salesEmail, setSalesEmail]             = useState(booking.sales_email ?? '')
  const [salesEmailTouched, setSalesEmailTouched] = useState(false)
  const [accountantContact, setAccountantContact] = useState(booking.accountant_contact ?? '')
  const [accountantPhone, setAccountantPhone]   = useState(booking.accountant_phone ?? '')
  const [accountantPhoneTouched, setAccountantPhoneTouched] = useState(false)
  const [accountantEmail, setAccountantEmail]   = useState(booking.accountant_email ?? '')
  const [accountantEmailTouched, setAccountantEmailTouched] = useState(false)
  const [ccEmail, setCcEmail]                   = useState(cleanLegacyEmailValue(booking.cc_email))
  const [ccEmailTouched, setCcEmailTouched]     = useState(false)
  const [mailAdvance, setMailAdvance]           = useState(booking.advance_invoice ?? '')
  const [associateComments, setAssociateComments] = useState(booking.associate_comments ?? '')
  const [placementFee, setPlacementFee]         = useState((booking as any).percent_fee ?? '')

  // ── Fetch pickup items ──────────────────────────────────────────────────────
  const fetchPickupItems = useCallback(async () => {
    setItemsLoading(true)
    setItemsError(null)
    try {
      const token = getToken()
      const res = await fetch(
        `${API_BASE}/api/event-revenue-detail-pickups?event_id=${booking.id}&per_page=100`,
        { headers: token ? { Authorization: `Bearer ${token}` } : {} },
      )
      const data = await res.json()
      if (!res.ok) {
        setItemsError(data?.message ?? 'Failed to load pickup items.')
        return
      }
      const list: RawPickupItem[] = Array.isArray(data) ? data : (data.data ?? [])

      const originals: Record<number, { quantity: string; contracted_rate: string; commissionable_rate: string }> = {}
      for (const o of (booking.booking_items ?? [])) {
        const rtId = (o as any).revenue_type_id as number | undefined
        if (rtId != null) {
          originals[rtId] = {
            quantity:            String((o as any).quantity            ?? ''),
            contracted_rate:     String((o as any).contracted_rate     ?? ''),
            commissionable_rate: String((o as any).commissionable_rate ?? ''),
          }
        }
      }

      setRows(list.map(item => ({
        id:                  item.id,
        revenue_type_id:     item.revenue_type_id,
        revenueTypeTitle:    item.revenue_type?.title ?? item.revenue_type?.name ?? `Type ${item.revenue_type_id}`,
        quantity:            String(item.quantity            ?? ''),
        contracted_rate:     String(item.contracted_rate     ?? ''),
        commissionable_rate: String(item.commissionable_rate ?? ''),
        orig_quantity:            originals[item.revenue_type_id]?.quantity            ?? '',
        orig_contracted_rate:     originals[item.revenue_type_id]?.contracted_rate     ?? '',
        orig_commissionable_rate: originals[item.revenue_type_id]?.commissionable_rate ?? '',
      })))
    } catch {
      setItemsError('Unable to reach the server.')
    } finally {
      setItemsLoading(false)
    }
  }, [booking.id, booking.booking_items])

  // ── Fetch revenue types ──────────────────────────────────────────────────────
  const fetchRevenueTypes = useCallback(async () => {
    try {
      const token = getToken()
      const res = await fetch(`${API_BASE}/api/revenue-types`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      if (!res.ok) return
      const data = await res.json()
      const list: ApiRevenueType[] = Array.isArray(data) ? data : (data.revenue_types ?? data.data ?? [])
      setAllRevenueTypes(list)
    } catch { /* optional */ }
  }, [])

  useEffect(() => { fetchPickupItems() }, [fetchPickupItems])
  useEffect(() => { fetchRevenueTypes() }, [fetchRevenueTypes])

  function updateRow(id: number, field: 'quantity' | 'contracted_rate' | 'commissionable_rate', value: string) {
    setRows(prev => prev.map(r => r.id === id ? { ...r, [field]: value } : r))
  }

  function addNewItem() { setNewItems(prev => [...prev, newPickupItem()]) }
  function removeNewItem(key: string) { setNewItems(prev => prev.filter(it => it._key !== key)) }
  function updateNewItem(key: string, field: keyof Omit<NewPickupItem, '_key'>, value: string) {
    setNewItems(prev => prev.map(it => it._key === key ? { ...it, [field]: value } : it))
  }

  // ── File helpers ────────────────────────────────────────────────────────────
  function handleFiles(incoming: FileList | null) {
    if (!incoming) return
    const next = Array.from(incoming)
    const prev = uploadedFilesRef.current
    const combined = [
      ...prev,
      ...next.filter(f => !prev.some(p => p.name === f.name && p.size === f.size)),
    ]
    const result = combined.length > MAX_FILES
      ? (setFileError(`Maximum ${MAX_FILES} files allowed.`), combined.slice(0, MAX_FILES))
      : (setFileError(null), combined)
    uploadedFilesRef.current = result
    setUploadedFiles(result)
  }

  function removeFile(index: number) {
    setFileError(null)
    const result = uploadedFilesRef.current.filter((_, i) => i !== index)
    uploadedFilesRef.current = result
    setUploadedFiles(result)
  }

  function removeExistingDoc(id: number) {
    setDeletedDocIds(prev => [...prev, id])
  }

  // ── Submit ──────────────────────────────────────────────────────────────────
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    if (!isValidPhone(salesPhone)) {
      setError('Please enter a valid Sales Phone number.')
      return
    }
    if (!isValidPhone(accountantPhone)) {
      setError('Please enter a valid Accountant Phone number.')
      return
    }
    if (!isValidEmail(salesEmail)) {
      setError('Please enter a valid Sales Email address.')
      return
    }
    if (!isValidEmail(accountantEmail)) {
      setError('Please enter a valid Accountant Email address.')
      return
    }
    if (!isValidEmailList(ccEmail)) {
      setError('Please enter valid, comma-separated CC Email addresses.')
      return
    }
    if (!isValidPercent(placementFee)) {
      setError(`Placement Fee: ${PERCENT_ERROR_MESSAGE}.`)
      return
    }
    setSaving(true)
    try {
      const token = getToken()
      const auth: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {}
      const files = uploadedFilesRef.current

      const existingPayload = rows.map(row => ({
        book_item:           row.revenue_type_id,
        quantity:            Number(row.quantity)            || 0,
        contracted_rate:     Number(row.contracted_rate)     || 0,
        commissionable_rate: Number(row.commissionable_rate) || 0,
      }))

      const newPayload = newItems
        .filter(it => it.book_item !== '')
        .map(it => ({
          book_item:           Number(it.book_item),
          quantity:            Number(it.quantity)            || 0,
          contracted_rate:     Number(it.contracted_rate)     || 0,
          commissionable_rate: Number(it.commissionable_rate) || 0,
        }))

      const itemsPayload = [...existingPayload, ...newPayload]

      let body: BodyInit
      let headers: Record<string, string> = auth

      const extraFields = {
        start_date:          startDate,
        end_date:            endDate,
        sales_contact:       salesContact,
        sales_phone:         salesPhone,
        sales_email:         salesEmail,
        accountant_contact:  accountantContact,
        accountant_phone:    accountantPhone,
        accountant_email:    accountantEmail,
        cc_email:            ccEmail,
        advance_invoice:     mailAdvance,
        associate_comments:  associateComments,
        placement_fee:       placementFee,
      }

      if (files.length > 0) {
        const fd = new FormData()
        itemsPayload.forEach((item, i) => {
          fd.append(`booking_items[${i}][book_item]`,           String(item.book_item))
          fd.append(`booking_items[${i}][quantity]`,            String(item.quantity))
          fd.append(`booking_items[${i}][contracted_rate]`,     String(item.contracted_rate))
          fd.append(`booking_items[${i}][commissionable_rate]`, String(item.commissionable_rate))
        })
        Object.entries(extraFields).forEach(([k, v]) => { if (v) fd.append(k, v) })
        deletedDocIds.forEach((id, i) => fd.append(`deleted_document_ids[${i}]`, String(id)))
        files.forEach(f => fd.append('file[]', f))
        body = fd
      } else {
        body    = JSON.stringify({ booking_items: itemsPayload, ...extraFields, deleted_document_ids: deletedDocIds })
        headers = { ...auth, 'Content-Type': 'application/json' }
      }

      const res = await fetch(`${API_BASE}/api/events/${booking.id}/pickup`, {
        method: 'POST',
        headers,
        body,
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data?.message ?? 'Failed to save pickup.')
        return
      }
      onSuccess()
    } catch {
      setError('Unable to reach the server. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  // ── Display helpers ─────────────────────────────────────────────────────────
  const brandTitle    = booking.brand?.title    ?? '—'
  const subBrandTitle = booking.sub_brand?.title ?? null
  const propertyTitle = booking.property?.title  ?? '—'
  const currencyLabel = booking.currency
    ? `${booking.currency.currency_code} — ${booking.currency.currency_name}`
    : '—'
  const companyTitle  = booking.company?.title ?? booking.company_name ?? '—'
  const programName   = booking.program_name   ?? booking.title ?? '—'
  const programTerm   = booking.program_term   ?? '—'
  const bookingDate   = fmtDate(booking.booking_date ?? booking.created_at)

  // Totals
  const origTotalQty  = rows.reduce((s, r) => s + (Number(r.orig_quantity)            || 0), 0)
  const origTotalRate = rows.reduce((s, r) => s + (Number(r.orig_contracted_rate)     || 0), 0)
  const origTotalComm = rows.reduce((s, r) => s + (Number(r.orig_commissionable_rate) || 0), 0)
  const pickTotalQty  = rows.reduce((s, r) => s + (Number(r.quantity)                 || 0), 0)
                      + newItems.reduce((s, it) => s + (Number(it.quantity)            || 0), 0)
  const pickTotalRate = rows.reduce((s, r) => s + (Number(r.contracted_rate)           || 0), 0)
                      + newItems.reduce((s, it) => s + (Number(it.contracted_rate)     || 0), 0)
  const pickTotalComm = rows.reduce((s, r) => s + (Number(r.commissionable_rate)       || 0), 0)
                      + newItems.reduce((s, it) => s + (Number(it.commissionable_rate) || 0), 0)

  return (
    <form onSubmit={handleSubmit} className="space-y-8">

      {/* Global error */}
      {error && (
        <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3">
          <AlertCircle size={14} className="text-red-500 mt-0.5 shrink-0" />
          <p data-testid="pickup-error" className="text-[13px] text-red-700 leading-snug">{error}</p>
        </div>
      )}

      {/* ── Section 1: Booking Info ─────────────────────────────────────────── */}
      <div>
        <SectionTitle>Booking Information</SectionTitle>
        <div className="space-y-5">

          {/* Core booking fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={lbl}>Booking ID</label>
              <Field icon={Hash}>
                <input readOnly value={String(booking.id)} className={disabledInput} />
              </Field>
            </div>

            <div>
              <label className={lbl}>Booking Date</label>
              <Field icon={Calendar}>
                <input readOnly value={bookingDate} className={disabledInput} />
              </Field>
            </div>

            <div>
              <label className={lbl}>Start Date</label>
              <Field icon={Calendar}>
                <input
                  type="date"
                  value={startDate}
                  onChange={e => setStartDate(e.target.value)}
                  className={editableInput}
                />
              </Field>
            </div>

            <div>
              <label className={lbl}>End Date</label>
              <Field icon={Calendar}>
                <input
                  type="date"
                  value={endDate}
                  onChange={e => setEndDate(e.target.value)}
                  className={editableInput}
                />
              </Field>
            </div>

            <div>
              <label className={lbl}>Brand</label>
              <Field icon={Building2}>
                <input readOnly value={brandTitle} className={disabledInput} />
              </Field>
            </div>

            {subBrandTitle && (
              <div>
                <label className={lbl}>Sub Brand</label>
                <Field icon={GitBranch}>
                  <input readOnly value={subBrandTitle} className={disabledInput} />
                </Field>
              </div>
            )}

            <div>
              <label className={lbl}>Property</label>
              <Field icon={Building2}>
                <input readOnly value={propertyTitle} className={disabledInput} />
              </Field>
            </div>

            <div>
              <label className={lbl}>Currency</label>
              <Field icon={DollarSign}>
                <input readOnly value={currencyLabel} className={disabledInput} />
              </Field>
            </div>

            <div>
              <label className={lbl}>Program Name</label>
              <Field icon={Briefcase}>
                <input readOnly value={programName} className={disabledInput} />
              </Field>
            </div>

            <div>
              <label className={lbl}>Program Term</label>
              <Field icon={Briefcase}>
                <input readOnly value={programTerm} className={disabledInput} />
              </Field>
            </div>

            <div>
              <label className={lbl}>Company</label>
              <Field icon={Building2}>
                <input readOnly value={companyTitle} className={disabledInput} />
              </Field>
            </div>
          </div>

          {/* Sales Contact */}
          <div>
            <p className={subGroupTitle}>Sales Contact</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className={lbl}>Name</label>
                <Field icon={User}>
                  <input
                    data-testid="pickup-sales_contact"
                    value={salesContact}
                    onChange={e => setSalesContact(e.target.value)}
                    placeholder="Sales contact name"
                    maxLength={100}
                    className={editableInput}
                  />
                </Field>
              </div>
              <div>
                <label className={lbl}>Phone</label>
                <Field icon={Phone}>
                  <input
                    data-testid="pickup-sales_phone"
                    value={salesPhone}
                    onChange={e => setSalesPhone(e.target.value)}
                    onBlur={() => setSalesPhoneTouched(true)}
                    placeholder="Sales phone"
                    maxLength={20}
                    className={`${editableInput}${salesPhoneTouched && !isValidPhone(salesPhone) ? ' border-red-300 focus:border-red-400 focus:ring-red-100' : ''}`}
                  />
                </Field>
                {salesPhoneTouched && !isValidPhone(salesPhone) && (
                  <p className="mt-1 text-[11px] text-red-500">{PHONE_ERROR_MESSAGE}</p>
                )}
              </div>
              <div>
                <label className={lbl}>Email</label>
                <Field icon={Mail}>
                  <input
                    data-testid="pickup-sales_email"
                    type="email"
                    value={salesEmail}
                    onChange={e => setSalesEmail(e.target.value)}
                    onBlur={() => setSalesEmailTouched(true)}
                    placeholder="sales@example.com"
                    maxLength={255}
                    className={`${editableInput}${salesEmailTouched && !isValidEmail(salesEmail) ? ' border-red-300 focus:border-red-400 focus:ring-red-100' : ''}`}
                  />
                </Field>
                {salesEmailTouched && !isValidEmail(salesEmail) && (
                  <p className="mt-1 text-[11px] text-red-500">{EMAIL_ERROR_MESSAGE}</p>
                )}
              </div>
            </div>
          </div>

          {/* Accounts Contact */}
          <div>
            <p className={subGroupTitle}>Accounts Contact</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className={lbl}>Name</label>
                <Field icon={User}>
                  <input
                    data-testid="pickup-accountant_contact"
                    value={accountantContact}
                    onChange={e => setAccountantContact(e.target.value)}
                    placeholder="Accounts contact name"
                    maxLength={100}
                    className={editableInput}
                  />
                </Field>
              </div>
              <div>
                <label className={lbl}>Phone</label>
                <Field icon={Phone}>
                  <input
                    data-testid="pickup-accountant_phone"
                    value={accountantPhone}
                    onChange={e => setAccountantPhone(e.target.value)}
                    onBlur={() => setAccountantPhoneTouched(true)}
                    placeholder="Accounts phone"
                    maxLength={20}
                    className={`${editableInput}${accountantPhoneTouched && !isValidPhone(accountantPhone) ? ' border-red-300 focus:border-red-400 focus:ring-red-100' : ''}`}
                  />
                </Field>
                {accountantPhoneTouched && !isValidPhone(accountantPhone) && (
                  <p className="mt-1 text-[11px] text-red-500">{PHONE_ERROR_MESSAGE}</p>
                )}
              </div>
              <div>
                <label className={lbl}>Email</label>
                <Field icon={Mail}>
                  <input
                    data-testid="pickup-accountant_email"
                    type="email"
                    value={accountantEmail}
                    onChange={e => setAccountantEmail(e.target.value)}
                    onBlur={() => setAccountantEmailTouched(true)}
                    placeholder="accounts@example.com"
                    maxLength={255}
                    className={`${editableInput}${accountantEmailTouched && !isValidEmail(accountantEmail) ? ' border-red-300 focus:border-red-400 focus:ring-red-100' : ''}`}
                  />
                </Field>
                {accountantEmailTouched && !isValidEmail(accountantEmail) && (
                  <p className="mt-1 text-[11px] text-red-500">{EMAIL_ERROR_MESSAGE}</p>
                )}
              </div>
            </div>
          </div>

          {/* CC Email, Mail Advance, Associate Comments */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={lbl}>CC Email</label>
              <Field icon={AtSign}>
                <input
                  data-testid="pickup-cc_email"
                  value={ccEmail}
                  onChange={e => setCcEmail(e.target.value)}
                  onBlur={() => setCcEmailTouched(true)}
                  placeholder="cc@example.com"
                  maxLength={500}
                  className={`${editableInput}${ccEmailTouched && !isValidEmailList(ccEmail) ? ' border-red-300 focus:border-red-400 focus:ring-red-100' : ''}`}
                />
              </Field>
              {ccEmailTouched && !isValidEmailList(ccEmail) && (
                <p className="mt-1 text-[11px] text-red-500">{EMAIL_LIST_ERROR_MESSAGE}</p>
              )}
            </div>
            <div>
              <label className={lbl}>Mail Adv Invoice</label>
              <Field icon={Mail}>
                <select
                  value={mailAdvance}
                  onChange={e => setMailAdvance(e.target.value)}
                  className={editableSelect}
                >
                  <option value="">— Select —</option>
                  <option value="true">Yes</option>
                  <option value="false">No</option>
                </select>
              </Field>
            </div>
            <div className="sm:col-span-2">
              <label className={lbl}>Associate Comments</label>
              <div className="relative">
                <MessageSquare size={13} className={`${iconCls} top-3 translate-y-0`} />
                <textarea
                  value={associateComments}
                  onChange={e => setAssociateComments(e.target.value)}
                  placeholder="Enter associate comments…"
                  rows={3}
                  maxLength={1000}
                  className="w-full pl-9 pr-3 py-2.5 text-[13px] border border-slate-200 rounded-lg bg-white focus:border-violet-400 focus:outline-none focus:ring-1 focus:ring-violet-100 transition-all placeholder:text-slate-300 resize-none"
                />
              </div>
            </div>
          </div>

        </div>
      </div>

      {/* ── Section 2: Booking Items — Pickup ──────────────────────────────── */}
      <div>
        <div className="flex items-center justify-between pb-2 border-b border-slate-100 mb-4">
          <h3 className="text-[11px] font-bold text-slate-400 uppercase tracking-widest">
            Booking Items — Pickup
          </h3>
          <button
            type="button"
            onClick={addNewItem}
            className="flex items-center gap-1.5 px-3 h-7 text-[12px] font-semibold text-violet-600 border border-violet-200 rounded-lg bg-violet-50 hover:bg-violet-100 transition-all"
          >
            <Plus size={12} strokeWidth={2.5} /> Add Item
          </button>
        </div>

        {/* Placement Fee */}
        <div className="mb-5 max-w-xs">
          <label className={lbl}>Placement Fee</label>
          <Field icon={Percent}>
            <PercentInput
              value={String(placementFee)}
              onChange={setPlacementFee}
              placeholder="e.g. 15"
              className={`${editableInput}${isValidPercent(placementFee) ? '' : ' border-red-300'}`}
            />
          </Field>
          {!isValidPercent(placementFee) && (
            <p className="mt-1 text-[11px] text-red-500">{PERCENT_ERROR_MESSAGE}</p>
          )}
        </div>

        {itemsLoading ? (
          <div className="space-y-2">
            {[1, 2, 3].map(i => (
              <div key={i} className="h-10 bg-slate-100 rounded-lg animate-pulse" />
            ))}
          </div>
        ) : itemsError ? (
          <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3">
            <AlertCircle size={14} className="text-red-500 mt-0.5 shrink-0" />
            <p className="text-[13px] text-red-700">{itemsError}</p>
          </div>
        ) : (rows.length === 0 && newItems.length === 0) ? (
          <p className="text-[13px] text-slate-400">No pickup items found. Use &ldquo;Add Item&rdquo; to add booking items.</p>
        ) : (
          <>
            {/* Column headers */}
            <div className="grid grid-cols-[2fr_1fr_1fr_1fr_1fr_1fr_1fr_auto] gap-2 px-1 mb-2">
              <span className={`${colHdr} text-slate-500`}>Revenue Type</span>
              <span className={`${colHdr} text-slate-400`}>Orig. Qty</span>
              <span className={`${colHdr} text-slate-400`}>Orig. Rate</span>
              <span className={`${colHdr} text-slate-400`}>Orig. Comm.</span>
              <span className={`${colHdr} text-violet-500`}>Pickup Qty</span>
              <span className={`${colHdr} text-violet-500`}>Pickup Rate</span>
              <span className={`${colHdr} text-violet-500`}>Pickup Comm.</span>
              <span className="w-7" />
            </div>

            {/* Existing pickup rows */}
            <div className="space-y-2">
              {rows.map(row => (
                <div
                  key={row.id}
                  className="grid grid-cols-[2fr_1fr_1fr_1fr_1fr_1fr_1fr_auto] gap-2 items-center bg-slate-50 border border-slate-100 rounded-xl px-3 py-2.5"
                >
                  <span className="text-[13px] font-medium text-slate-600 truncate pr-1">
                    {row.revenueTypeTitle}
                  </span>
                  <input readOnly value={row.orig_quantity || '—'} className={readCell} />
                  <input readOnly value={row.orig_contracted_rate     ? formatMoneyDisplay(row.orig_contracted_rate)     : '—'} className={readCell} />
                  <input readOnly value={row.orig_commissionable_rate ? formatMoneyDisplay(row.orig_commissionable_rate) : '—'} className={readCell} />
                  <input
                    type="number" min={0}
                    value={row.quantity}
                    onChange={e => updateRow(row.id, 'quantity', e.target.value)}
                    placeholder="0"
                    className={editCell}
                  />
                  <MoneyInput
                    value={row.contracted_rate}
                    onChange={v => updateRow(row.id, 'contracted_rate', v)}
                    placeholder="0.00"
                    className={editCell}
                  />
                  <MoneyInput
                    value={row.commissionable_rate}
                    onChange={v => updateRow(row.id, 'commissionable_rate', v)}
                    placeholder="0.00"
                    className={editCell}
                  />
                  <span className="w-7" />
                </div>
              ))}

              {/* New items added by user */}
              {newItems.map(item => (
                <div
                  key={item._key}
                  className="grid grid-cols-[2fr_1fr_1fr_1fr_1fr_1fr_1fr_auto] gap-2 items-center bg-violet-50 border border-violet-100 rounded-xl px-3 py-2.5"
                >
                  <select
                    value={item.book_item}
                    onChange={e => updateNewItem(item._key, 'book_item', e.target.value)}
                    className={newSelectCell}
                  >
                    <option value="">— Select —</option>
                    {allRevenueTypes.map(t => (
                      <option key={t.id} value={t.id}>{t.title ?? t.name}</option>
                    ))}
                  </select>
                  <input readOnly value="—" className={readCell} />
                  <input readOnly value="—" className={readCell} />
                  <input readOnly value="—" className={readCell} />
                  <input
                    type="number" min={0}
                    value={item.quantity}
                    onChange={e => updateNewItem(item._key, 'quantity', e.target.value)}
                    placeholder="0"
                    className={editCell}
                  />
                  <MoneyInput
                    value={item.contracted_rate}
                    onChange={v => updateNewItem(item._key, 'contracted_rate', v)}
                    placeholder="0.00"
                    className={editCell}
                  />
                  <MoneyInput
                    value={item.commissionable_rate}
                    onChange={v => updateNewItem(item._key, 'commissionable_rate', v)}
                    placeholder="0.00"
                    className={editCell}
                  />
                  <button
                    type="button"
                    onClick={() => removeNewItem(item._key)}
                    className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 transition-all"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>

            {/* Totals row */}
            <div className="grid grid-cols-[2fr_1fr_1fr_1fr_1fr_1fr_1fr_auto] gap-2 px-4 pt-3 mt-1 border-t border-slate-100">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Total</span>
              <span className="text-[12px] font-semibold text-slate-400 px-2">{origTotalQty  || '—'}</span>
              <span className="text-[12px] font-semibold text-slate-400 px-2">{origTotalRate ? origTotalRate.toFixed(2) : '—'}</span>
              <span className="text-[12px] font-semibold text-slate-400 px-2">{origTotalComm ? origTotalComm.toFixed(2) : '—'}</span>
              <span className="text-[12px] font-semibold text-violet-600 px-2">{pickTotalQty  || '—'}</span>
              <span className="text-[12px] font-semibold text-violet-600 px-2">{pickTotalRate ? pickTotalRate.toFixed(2) : '—'}</span>
              <span className="text-[12px] font-semibold text-violet-600 px-2">{pickTotalComm ? pickTotalComm.toFixed(2) : '—'}</span>
              <span className="w-7" />
            </div>
          </>
        )}
      </div>

      {/* ── Section 3: Documents ───────────────────────────────────────────── */}
      <div>
        <SectionTitle>Documents</SectionTitle>

        {/* Existing docs */}
        {(booking.documents ?? []).filter(d => !deletedDocIds.includes(d.id)).length > 0 && (
          <div className="mb-4 space-y-2">
            <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-2">
              Attached Documents
            </p>
            {(booking.documents ?? []).filter(d => !deletedDocIds.includes(d.id)).map(doc => (
              <div
                key={doc.id}
                className="flex items-center gap-2.5 px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl"
              >
                <FileIcon size={14} className="text-slate-400 shrink-0" />
                <span className="text-[13px] text-slate-700 flex-1 truncate">{doc.filename}</span>
                {doc.document_type && (
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 uppercase tracking-wide shrink-0">
                    {doc.document_type}
                  </span>
                )}
                {doc.url && (
                  <a
                    href={doc.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-400 hover:text-blue-500 hover:bg-blue-50 transition-all shrink-0"
                  >
                    <ExternalLink size={13} />
                  </a>
                )}
                {doc.document_type === 'pickup' && (
                  <button
                    type="button"
                    onClick={() => removeExistingDoc(doc.id)}
                    className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 transition-all shrink-0"
                    title="Remove document"
                  >
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Drop zone */}
        <div
          className={`border-2 border-dashed rounded-xl px-6 py-8 flex flex-col items-center gap-3 cursor-pointer transition-all ${
            isDragging
              ? 'border-violet-400 bg-violet-50'
              : 'border-slate-200 hover:border-slate-300 bg-slate-50'
          }`}
          onClick={() => fileInputRef.current?.click()}
          onDragOver={e => { e.preventDefault(); setIsDragging(true) }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={e => { e.preventDefault(); setIsDragging(false); handleFiles(e.dataTransfer.files) }}
        >
          <UploadCloud size={22} className={isDragging ? 'text-violet-500' : 'text-slate-400'} />
          <div className="text-center">
            <p className="text-[13px] font-medium text-slate-600">
              Drop files here or click to browse
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">Up to {MAX_FILES} files</p>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            className="hidden"
            onChange={e => handleFiles(e.target.files)}
          />
        </div>

        {fileError && (
          <p className="mt-2 text-[12px] text-amber-600">{fileError}</p>
        )}

        {uploadedFiles.length > 0 && (
          <div className="mt-3 space-y-2">
            {uploadedFiles.map((file, i) => (
              <div
                key={i}
                className="flex items-center gap-2.5 px-3 py-2.5 bg-violet-50 border border-violet-200 rounded-xl"
              >
                <FileIcon size={14} className="text-violet-500 shrink-0" />
                <span className="text-[13px] text-slate-700 flex-1 truncate">{file.name}</span>
                <span className="text-[11px] text-slate-400 shrink-0">
                  {(file.size / 1024).toFixed(0)} KB
                </span>
                <button
                  type="button"
                  onClick={() => removeFile(i)}
                  className="text-slate-400 hover:text-red-500 transition-colors shrink-0"
                >
                  <X size={13} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── Actions ─────────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between pt-5 border-t border-slate-100">
        <button
          type="button"
          data-testid="pickup-cancel"
          onClick={onCancel}
          className="px-4 h-9 text-[13px] font-medium text-slate-500 hover:text-slate-700 transition-colors"
        >
          Cancel
        </button>
        <button
          type="submit"
          data-testid="pickup-submit"
          disabled={saving || itemsLoading}
          className="flex items-center gap-2 px-6 h-9 bg-violet-600 hover:bg-violet-700 text-white text-[13px] font-semibold rounded-lg shadow-sm shadow-violet-200 transition-all disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {saving
            ? <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            : <Save size={14} />}
          Save Pickup
        </button>
      </div>

    </form>
  )
}
