'use client'

import { Suspense, useState } from 'react'
import Image from 'next/image'
import { useSearchParams } from 'next/navigation'
import { Globe, Mail, Lock, Eye, EyeOff, ArrowRight, AlertCircle, CheckCircle2, Check, X } from 'lucide-react'
import clsx from 'clsx'
import { API_BASE } from '@/lib/auth'

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())
}

export default function ForgotPasswordPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-50" />}>
      <ForgotPasswordContent />
    </Suspense>
  )
}

function ForgotPasswordContent() {
  const searchParams = useSearchParams()
  const token = searchParams.get('token')
  const email = searchParams.get('email')
  const isResetMode = !!token

  const [logoError, setLogoError] = useState(false)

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

        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-7">
          {isResetMode ? <ResetPasswordForm token={token} email={email} /> : <RequestResetForm />}
        </div>
      </div>
    </div>
  )
}

function RequestResetForm() {
  const [emailInput, setEmailInput] = useState('')
  const [touched, setTouched] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)

  const emailValid = isValidEmail(emailInput)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)

    if (!emailValid) {
      setError('Please enter a valid email address.')
      return
    }

    setSubmitting(true)
    try {
      const res = await fetch(`${API_BASE}/api/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: emailInput }),
      })
      const data = await res.json().catch(() => ({}))

      if (!res.ok) {
        setError((data as { message?: string })?.message || 'Something went wrong. Please try again.')
        return
      }

      setSuccess(true)
    } catch {
      setError('Unable to reach the server. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  if (success) {
    return (
      <div data-testid="forgot-success" className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-3">
        <CheckCircle2 size={16} className="text-emerald-500 mt-0.5 shrink-0" />
        <p className="text-[13px] text-emerald-800 leading-snug">
          If an account exists for <strong>{emailInput}</strong>, you&apos;ll receive a password reset link shortly.
        </p>
      </div>
    )
  }

  return (
    <>
      <div className="mb-6">
        <h2 className="text-[20px] font-bold text-brand-navy tracking-tight">Forgot your password?</h2>
        <p className="text-slate-500 text-[13px] mt-1">
          Enter your email address and we&apos;ll send you a link to reset it.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {error && (
          <div data-testid="forgot-error" className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-3">
            <AlertCircle size={15} className="text-red-500 mt-0.5 shrink-0" />
            <p className="text-[13px] text-red-700 leading-snug">{error}</p>
          </div>
        )}

        <div>
          <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
            Email address
          </label>
          <div className="relative">
            <Mail size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              required
              maxLength={128}
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              onBlur={() => setTouched(true)}
              placeholder="you@example.com"
              data-testid="forgot-email"
              autoComplete="email"
              className={clsx(
                'w-full pl-10 pr-3.5 h-11 text-[14px] border rounded-xl bg-slate-50/60 placeholder-slate-400 text-slate-800',
                'hover:bg-white focus:bg-white focus:outline-none focus:ring-2 transition-all duration-150',
                touched && !emailValid
                  ? 'border-red-300 focus:border-red-400 focus:ring-red-100'
                  : 'border-slate-200 hover:border-brand-navy/30 focus:border-brand-navy/40 focus:ring-brand-navy/10'
              )}
            />
          </div>
          {touched && !emailValid && (
            <p data-testid="forgot-email-error" className="mt-1.5 text-[12px] text-red-500">
              Enter a valid email address
            </p>
          )}
        </div>

        <button
          type="submit"
          disabled={submitting}
          data-testid="forgot-submit"
          className="w-full h-11 mt-1 bg-brand-navy text-white font-semibold text-[14px] rounded-xl
            hover:bg-brand-navy/90 active:bg-brand-navy/80 active:scale-[0.98]
            disabled:opacity-60 disabled:cursor-not-allowed disabled:active:scale-100
            transition-all duration-150 flex items-center justify-center gap-2
            shadow-md shadow-brand-navy/20 hover:shadow-lg hover:shadow-brand-navy/25
            focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-navy/50 focus-visible:ring-offset-2"
        >
          {submitting ? (
            <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          ) : (
            <>
              Send reset link
              <ArrowRight size={15} />
            </>
          )}
        </button>

        <div className="pt-1 text-center">
          <a href="/login" className="text-[13px] font-medium text-slate-400 hover:text-slate-600 transition-colors duration-150">
            Back to sign in
          </a>
        </div>
      </form>
    </>
  )
}

function ResetPasswordForm({ token, email }: { token: string | null; email: string | null }) {
  const [newPw, setNewPw] = useState('')
  const [confirmPw, setConfirmPw] = useState('')
  const [showNewPw, setShowNewPw] = useState(false)
  const [showConfirmPw, setShowConfirmPw] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)

  const pwRules = [
    { label: 'At least 8 characters', pass: newPw.length >= 8 },
    { label: 'One uppercase letter', pass: /[A-Z]/.test(newPw) },
    { label: 'One number', pass: /[0-9]/.test(newPw) },
    { label: 'One special character', pass: /[^A-Za-z0-9]/.test(newPw) },
  ]
  const newPwTouched = newPw.length > 0
  const confirmTouched = confirmPw.length > 0
  const passwordsMatch = newPw === confirmPw

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)

    if (!email) {
      setError('This reset link is invalid or has expired. Please request a new one.')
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

    setSubmitting(true)
    try {
      const res = await fetch(`${API_BASE}/api/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token,
          email,
          password: newPw,
          password_confirmation: confirmPw,
        }),
      })
      const data = await res.json().catch(() => ({}))

      if (!res.ok) {
        setError((data as { message?: string })?.message || 'Something went wrong. Please try again.')
        return
      }

      setSuccess(true)
    } catch {
      setError('Unable to reach the server. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  if (success) {
    return (
      <div data-testid="reset-success" className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-3">
        <CheckCircle2 size={16} className="text-emerald-500 mt-0.5 shrink-0" />
        <div>
          <p className="text-[13px] text-emerald-800 leading-snug">
            Password reset successfully. You can now sign in with your new password.
          </p>
          <a href="/login" className="mt-1.5 inline-block text-[13px] font-semibold text-emerald-700 hover:underline">
            Back to sign in
          </a>
        </div>
      </div>
    )
  }

  return (
    <>
      <div className="mb-6">
        <h2 className="text-[20px] font-bold text-brand-navy tracking-tight">Set a new password</h2>
        <p className="text-slate-500 text-[13px] mt-1">
          Choose a new password to finish resetting your account.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {error && (
          <div data-testid="reset-error" className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-3">
            <AlertCircle size={15} className="text-red-500 mt-0.5 shrink-0" />
            <p className="text-[13px] text-red-700 leading-snug">{error}</p>
          </div>
        )}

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
              data-testid="reset-new-password"
              className="w-full pl-10 pr-11 h-11 text-[14px] border border-slate-200 rounded-xl
                bg-slate-50/60 placeholder-slate-400 text-slate-800
                hover:border-brand-navy/30 hover:bg-white
                focus:bg-white focus:border-brand-navy/40 focus:outline-none focus:ring-2 focus:ring-brand-navy/10
                transition-all duration-150"
            />
            <button
              type="button"
              aria-label={showNewPw ? 'Hide password' : 'Show password'}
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
              data-testid="reset-confirm-password"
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
              aria-label={showConfirmPw ? 'Hide password' : 'Show password'}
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

        <button
          type="submit"
          disabled={submitting}
          data-testid="reset-submit"
          className="w-full h-11 mt-1 bg-brand-navy text-white font-semibold text-[14px] rounded-xl
            hover:bg-brand-navy/90 active:bg-brand-navy/80 active:scale-[0.98]
            disabled:opacity-60 disabled:cursor-not-allowed disabled:active:scale-100
            transition-all duration-150 flex items-center justify-center gap-2
            shadow-md shadow-brand-navy/20 hover:shadow-lg hover:shadow-brand-navy/25
            focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-navy/50 focus-visible:ring-offset-2"
        >
          {submitting ? (
            <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          ) : (
            <>
              Reset password
              <ArrowRight size={15} />
            </>
          )}
        </button>
      </form>
    </>
  )
}
