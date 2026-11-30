'use client'

import { useEffect, useRef, useState } from 'react'
import { Search, X, AlertCircle, ArrowRight, Building2, ShieldCheck, XCircle } from 'lucide-react'
import { API_BASE, getToken } from '@/lib/auth'

interface CompanyMatch {
  id?: number
  company_name: string
  status?: string | null
}

interface Props {
  onClose: () => void
  onNotFound: (companyName: string) => void
  accounts?: CompanyMatch[]
}

export default function AccountSearchModal({ onClose, onNotFound, accounts = [] }: Props) {
  const [query, setQuery] = useState('')
  const [showDropdown, setShowDropdown] = useState(false)
  const [verifying, setVerifying] = useState(false)
  const [verifyResult, setVerifyResult] = useState<{ success: boolean; message: string } | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const wrapperRef = useRef<HTMLDivElement>(null)

  useEffect(() => { inputRef.current?.focus() }, [])

  // Escape key closes modal
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  // Click outside closes dropdown
  useEffect(() => {
    function onMouseDown(e: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setShowDropdown(false)
      }
    }
    document.addEventListener('mousedown', onMouseDown)
    return () => document.removeEventListener('mousedown', onMouseDown)
  }, [])

  // Reset verify result on every query change
  useEffect(() => { setVerifyResult(null) }, [query])

  // Client-side filtering — no API call
  const trimmed = query.trim()
  const matches: CompanyMatch[] = trimmed
    ? accounts
        .filter(a => a.company_name.toLowerCase().includes(trimmed.toLowerCase()))
        .slice(0, 10)
    : []

  const hasMatches = matches.length > 0

  function selectCompany(name: string) {
    setQuery(name)
    setShowDropdown(false)
  }

  async function handleCreateAccount() {
    const name = trimmed
    if (!name) return
    setVerifying(true)
    setVerifyResult(null)
    try {
      const token = getToken()
      const res = await fetch(
        `${API_BASE}/api/leads/verify-account/${encodeURIComponent(name)}`,
        { headers: token ? { Authorization: `Bearer ${token}` } : {} }
      )
      const data = await res.json().catch(() => ({}))
      if (res.ok) {
        onNotFound(name)
      } else {
        setVerifyResult({
          success: false,
          message: data.message ?? 'Verification failed. Please try a different name.',
        })
      }
    } catch {
      setVerifyResult({ success: false, message: 'Unable to reach the server.' })
    } finally {
      setVerifying(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between mb-5">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-50 flex items-center justify-center shrink-0">
              <Building2 size={16} className="text-blue-600" />
            </div>
            <div>
              <h3 className="text-[15px] font-semibold text-slate-800">New Account</h3>
              <p className="text-[12px] text-slate-400 mt-0.5">Search to check availability</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition-colors shrink-0"
          >
            <X size={15} />
          </button>
        </div>

        {/* Search input + autocomplete dropdown */}
        <div ref={wrapperRef} className="relative mb-4">
          <div className="relative">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
            />
            <input
              data-testid="account-search-modal-input"
              ref={inputRef}
              type="text"
              value={query}
              onChange={e => { setQuery(e.target.value); setShowDropdown(true) }}
              onFocus={() => { if (query.trim() && matches.length > 0) setShowDropdown(true) }}
              placeholder="Type a company name to search…"
              maxLength={150}
              autoComplete="off"
              className="w-full pl-9 pr-9 h-10 text-[13px] border border-slate-200 rounded-lg bg-slate-50 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-300 transition-all"
            />
            {query && (
              <button
                type="button"
                onClick={() => { setQuery(''); setShowDropdown(false) }}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors"
              >
                <X size={13} />
              </button>
            )}
          </div>

          {/* Autocomplete dropdown */}
          {showDropdown && matches.length > 0 && (
            <div className="absolute z-20 left-0 right-0 top-full mt-1 bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden">
              <div className="px-3 py-2 bg-slate-50 border-b border-slate-100 flex items-center gap-1.5">
                <AlertCircle size={12} className="text-amber-500 shrink-0" />
                <span className="text-[11px] font-semibold text-slate-500">
                  {matches.length === 1
                    ? '1 existing account found'
                    : `${matches.length} existing accounts found`}
                </span>
              </div>
              <div className="max-h-48 overflow-y-auto divide-y divide-slate-50">
                {matches.map((c, i) => (
                  <button
                    key={c.id ?? i}
                    type="button"
                    onMouseDown={e => e.preventDefault()}
                    onClick={() => selectCompany(c.company_name)}
                    className="w-full flex items-center justify-between gap-3 px-3 py-2.5 hover:bg-slate-50 transition-colors text-left"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Building2 size={13} className="text-slate-400 shrink-0" />
                      <span className="text-[13px] text-slate-700 truncate">{c.company_name}</span>
                    </div>
                    {c.status && (
                      <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
                        c.status.toLowerCase() === 'active'
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-slate-100 text-slate-500'
                      }`}>
                        {c.status.charAt(0).toUpperCase() + c.status.slice(1)}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Existing account warning (shown when dropdown is dismissed but match exists) */}
        {hasMatches && !showDropdown && (
          <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 mb-4">
            <AlertCircle size={13} className="text-amber-500 shrink-0" />
            <p className="text-[12px] text-amber-700">
              <span className="font-semibold">&quot;{trimmed}&quot;</span> already exists in the system.
            </p>
          </div>
        )}

        {/* Verify result banner */}
        {verifyResult && (
          <div data-testid="account-search-modal-result" className={`flex items-start gap-2.5 rounded-lg border px-3 py-2.5 mb-4 ${
            verifyResult.success ? 'border-emerald-200 bg-emerald-50' : 'border-red-200 bg-red-50'
          }`}>
            {verifyResult.success
              ? <ShieldCheck size={14} className="text-emerald-500 shrink-0 mt-0.5" />
              : <XCircle size={14} className="text-red-500 shrink-0 mt-0.5" />}
            <p className={`text-[13px] ${verifyResult.success ? 'text-emerald-700' : 'text-red-700'}`}>
              {verifyResult.message}
            </p>
          </div>
        )}

        {/* Actions */}
        <div className="flex gap-2">
          <button
            type="button"
            data-testid="account-search-modal-cancel"
            onClick={onClose}
            className="h-9 px-4 text-[13px] font-medium text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50 transition-all"
          >
            Cancel
          </button>

          <button
            type="button"
            data-testid="account-search-modal-create"
            onClick={handleCreateAccount}
            disabled={!trimmed || verifying}
            className="flex-1 flex items-center justify-center gap-1.5 h-9 px-4 text-[13px] font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {verifying
              ? <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              : <ArrowRight size={13} />}
            {verifying ? 'Verifying…' : 'Create Account'}
          </button>
        </div>
      </div>
    </div>
  )
}
