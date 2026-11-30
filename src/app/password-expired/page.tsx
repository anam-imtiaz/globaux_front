'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import {
  Globe,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  AlertTriangle,
  AlertCircle,
  Check,
  X,
  LogOut,
} from 'lucide-react'
import clsx from 'clsx'
import { useAuth } from '@/context/AuthContext'
import { API_BASE, getPendingPasswordReset, clearPendingPasswordReset } from '@/lib/auth'

export default function PasswordExpiredPage() {
  const { token, user, passwordExpired, isLoading, clearPasswordExpired, login, logout } = useAuth()
  const router = useRouter()

  // Two ways to land here:
  //  - "pending": login was rejected with password_expired and no token/user
  //    was ever issued — the username came along via sessionStorage instead.
  //  - "session": an existing authenticated session was later found expired
  //    (e.g. on /auth/me refresh) — a real token/user already exist.
  const [pendingUsername, setPendingUsername] = useState<string | null>(null)
  const [checkedPending, setCheckedPending] = useState(false)

  const [showCurrentPw, setShowCurrentPw] = useState(false)
  const [showNewPw, setShowNewPw] = useState(false)
  const [showConfirmPw, setShowConfirmPw] = useState(false)
  const [currentPw, setCurrentPw] = useState('')
  const [newPw, setNewPw] = useState('')
  const [confirmPw, setConfirmPw] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [logoError, setLogoError] = useState(false)

  const pwRules = [
    { label: 'At least 8 characters', pass: newPw.length >= 8 },
    { label: 'One uppercase letter', pass: /[A-Z]/.test(newPw) },
    { label: 'One number', pass: /[0-9]/.test(newPw) },
    { label: 'One special character', pass: /[^A-Za-z0-9]/.test(newPw) },
  ]
  const newPwTouched = newPw.length > 0
  const confirmTouched = confirmPw.length > 0
  const passwordsMatch = newPw === confirmPw

  useEffect(() => {
    setPendingUsername(getPendingPasswordReset())
    setCheckedPending(true)
  }, [])

  useEffect(() => {
    if (!checkedPending || isLoading) return
    if (token) {
      if (!passwordExpired) router.replace('/dashboard')
      return
    }
    // No token — only valid if we arrived here via the rejected-login flow.
    if (!pendingUsername) {
      router.replace('/login')
    }
  }, [checkedPending, isLoading, token, passwordExpired, pendingUsername, router])

  const mode: 'session' | 'pending' | null = token ? 'session' : pendingUsername ? 'pending' : null

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    if (!currentPw) {
      setError('Enter your current password.')
      return
    }
    if (!pwRules.every((r) => r.pass)) {
      setError('New password does not meet the requirements.')
      return
    }
    if (!passwordsMatch) {
      setError('Passwords do not match.')
      return
    }
    setSaving(true)
    try {
      const res = await fetch(`${API_BASE}/api/auth/change-expired-password`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          ...(mode === 'pending' ? { username: pendingUsername } : {}),
          current_password: currentPw,
          password: newPw,
          password_confirmation: confirmPw,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error((data as { message?: string }).message ?? 'Failed to reset password.')
      }

      if (mode === 'session') {
        clearPasswordExpired()
        router.replace('/dashboard')
        return
      }

      // Pending mode: no session existed before this call. If the backend
      // hands back a token now, log straight in; otherwise send them to sign
      // in normally with the new password.
      clearPendingPasswordReset()
      if (data?.token) {
        login(data.token, data.user, false, data)
        router.replace('/dashboard')
      } else {
        router.replace('/login')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reset password.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
      <div className="w-full max-w-[420px]">

        {/* Logo */}
        <div className="flex items-center justify-center gap-2.5 mb-8">
          {logoError ? (
            <>
              <Globe size={20} className="text-brand-navy" />
              <span className="font-bold text-[15px] tracking-tight text-brand-navy">GlobauxSource</span>
            </>
          ) : (
            <div className="relative h-10 w-36">
              <Image
                src="/logo.png"
                alt="GlobauxSource"
                fill
                className="object-contain"
                onError={() => setLogoError(true)}
                priority
              />
            </div>
          )}
        </div>

        {/* Form card */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-7">

          {/* Expiry notice */}
          <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-3 mb-5">
            <AlertTriangle size={16} className="text-amber-500 mt-0.5 shrink-0" />
            <p className="text-[13px] text-amber-800 leading-snug">
              Your password has expired. Please reset it to continue.
            </p>
          </div>

          <div className="mb-6">
            <h2 className="text-[20px] font-bold text-brand-navy tracking-tight">Reset your password</h2>
            <p className="text-slate-500 text-[13px] mt-1">
              {(user?.first_name as string | undefined) ?? user?.name ?? pendingUsername ?? 'Welcome'}, choose a new password to continue to your account.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>

            {error && (
              <div data-testid="expired-error" className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-3">
                <AlertCircle size={15} className="text-red-500 mt-0.5 shrink-0" />
                <p className="text-[13px] text-red-700 leading-snug">{error}</p>
              </div>
            )}

            {/* Current password */}
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
                Current password
              </label>
              <div className="relative">
                <Lock size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <input
                  type={showCurrentPw ? 'text' : 'password'}
                  required
                  maxLength={128}
                  value={currentPw}
                  onChange={(e) => setCurrentPw(e.target.value)}
                  placeholder="••••••••"
                  data-testid="expired-current-password"
                  className="w-full pl-10 pr-11 h-11 text-[14px] border border-slate-200 rounded-xl
                    bg-slate-50/60 placeholder-slate-400 text-slate-800
                    hover:border-brand-navy/30 hover:bg-white
                    focus:bg-white focus:border-brand-navy/40 focus:outline-none focus:ring-2 focus:ring-brand-navy/10
                    transition-all duration-150"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrentPw((p) => !p)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-brand-navy transition-colors duration-150 p-0.5 rounded"
                >
                  {showCurrentPw ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            {/* New password */}
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
                New password
              </label>
              <div className="relative">
                <Lock size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <input
                  type={showNewPw ? 'text' : 'password'}
                  required
                  maxLength={128}
                  value={newPw}
                  onChange={(e) => setNewPw(e.target.value)}
                  placeholder="••••••••"
                  data-testid="expired-new-password"
                  className="w-full pl-10 pr-11 h-11 text-[14px] border border-slate-200 rounded-xl
                    bg-slate-50/60 placeholder-slate-400 text-slate-800
                    hover:border-brand-navy/30 hover:bg-white
                    focus:bg-white focus:border-brand-navy/40 focus:outline-none focus:ring-2 focus:ring-brand-navy/10
                    transition-all duration-150"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPw((p) => !p)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-brand-navy transition-colors duration-150 p-0.5 rounded"
                >
                  {showNewPw ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
              {newPwTouched && (
                <ul className="mt-2 space-y-1">
                  {pwRules.map((rule) => (
                    <li key={rule.label} className={clsx('flex items-center gap-1.5 text-[12px]', rule.pass ? 'text-emerald-600' : 'text-slate-400')}>
                      {rule.pass ? <Check size={11} className="shrink-0" /> : <X size={11} className="shrink-0" />}
                      {rule.label}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Confirm new password */}
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
                Confirm new password
              </label>
              <div className="relative">
                <Lock size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <input
                  type={showConfirmPw ? 'text' : 'password'}
                  required
                  maxLength={128}
                  value={confirmPw}
                  onChange={(e) => setConfirmPw(e.target.value)}
                  placeholder="••••••••"
                  data-testid="expired-confirm-password"
                  className={clsx(
                    'w-full pl-10 pr-11 h-11 text-[14px] border rounded-xl bg-slate-50/60 placeholder-slate-400 text-slate-800',
                    'hover:bg-white focus:bg-white focus:outline-none focus:ring-2 transition-all duration-150',
                    confirmTouched && !passwordsMatch
                      ? 'border-red-300 focus:border-red-400 focus:ring-red-100'
                      : 'border-slate-200 hover:border-brand-navy/30 focus:border-brand-navy/40 focus:ring-brand-navy/10'
                  )}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPw((p) => !p)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-brand-navy transition-colors duration-150 p-0.5 rounded"
                >
                  {showConfirmPw ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
              {confirmTouched && !passwordsMatch && (
                <p className="mt-1.5 text-[12px] text-red-500">Passwords do not match.</p>
              )}
            </div>

            {/* Submit */}
            <button
              type="submit"
              disabled={saving}
              data-testid="expired-submit"
              className="w-full h-11 mt-1 bg-brand-navy text-white font-semibold text-[14px] rounded-xl
                hover:bg-brand-navy/90 active:bg-brand-navy/80 active:scale-[0.98]
                disabled:opacity-60 disabled:cursor-not-allowed disabled:active:scale-100
                transition-all duration-150 flex items-center justify-center gap-2
                shadow-md shadow-brand-navy/20 hover:shadow-lg hover:shadow-brand-navy/25
                focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-navy/50 focus-visible:ring-offset-2"
            >
              {saving ? (
                <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <>
                  Reset password
                  <ArrowRight size={15} />
                </>
              )}
            </button>

            <div className="pt-1 text-center">
              <button
                type="button"
                onClick={() => {
                  if (mode === 'session') logout()
                  else clearPendingPasswordReset()
                  router.replace('/login')
                }}
                className="inline-flex items-center gap-1.5 text-[13px] font-medium text-slate-400 hover:text-slate-600 transition-colors duration-150"
              >
                <LogOut size={13} />
                Back to sign in
              </button>
            </div>

          </form>
        </div>
      </div>
    </div>
  )
}
