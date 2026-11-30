'use client'

import { useState, useEffect } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  Globe,
  User,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  CheckCircle2,
  Calendar,
  Users,
  UserCheck,
  AlertCircle,
} from 'lucide-react'
import clsx from 'clsx'
import { useAuth } from '@/context/AuthContext'
import { API_BASE, setPendingPasswordReset } from '@/lib/auth'

const features = [
  'Real-time booking and program tracking',
  'Automated commission calculations',
  'Client and supplier account records',
  'Statements and payout history',
]

interface PublicStats {
  total_bookings?: number
  active_clients?: number
  sales_reps?: number
}

// Shown until the live counts arrive (or if the request fails) so the panel
// never renders empty.
const FALLBACK_STATS: Required<PublicStats> = {
  total_bookings: 1247,
  active_clients: 89,
  sales_reps: 42,
}

function useHighlights(stats: PublicStats | null) {
  const n = (v: number | undefined, fallback: number) =>
    (v ?? fallback).toLocaleString()

  return [
    {
      icon: Calendar,
      value: n(stats?.total_bookings, FALLBACK_STATS.total_bookings),
      label: 'Bookings Managed',
      color: 'text-blue-300',
    },
    {
      icon: Users,
      value: n(stats?.active_clients, FALLBACK_STATS.active_clients),
      label: 'Active Clients',
      color: 'text-cyan-300',
    },
    {
      icon: UserCheck,
      value: n(stats?.sales_reps, FALLBACK_STATS.sales_reps),
      label: 'Sales Reps',
      color: 'text-violet-300',
    },
  ]
}

export default function LoginPage() {
  const [showPw, setShowPw] = useState(false)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [logoError, setLogoError] = useState(false)
  const [stats, setStats] = useState<PublicStats | null>(null)

  const { login, token, isLoading, passwordExpired } = useAuth()
  const router = useRouter()
  const highlights = useHighlights(stats)

  useEffect(() => {
    if (isLoading) return
    if (token) {
      router.replace(passwordExpired ? '/password-expired' : '/dashboard')
    }
  }, [token, isLoading, passwordExpired, router])

  useEffect(() => {
    let cancelled = false
    fetch(`${API_BASE}/api/public/stats`)
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => {
        if (!cancelled && body) setStats(body.data ?? body)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      const res = await fetch(`${API_BASE}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      })
      const data = await res.json().catch(() => ({}))

      // A password_expired response is terminal regardless of the HTTP status —
      // no session/token was ever issued, so stash the username for the
      // /password-expired page to pick up.
      if ((data as { password_expired?: boolean })?.password_expired) {
        setPendingPasswordReset(username)
        router.push('/password-expired')
        return
      }

      if (!res.ok) {
        const msg = data?.message ?? ''
        setError(
          msg.toLowerCase().includes('route') && msg.toLowerCase().includes('not defined')
            ? 'Unable to reach the server. Please try again.'
            : msg || 'Invalid username or password.'
        )
        return
      }
      login(data.token, data.user, remember, data)
      router.push('/dashboard')
    } catch {
      setError('Unable to reach the server. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex bg-slate-50">

      {/* ── Left: Branding panel ── */}
      <div className="hidden lg:flex w-[460px] xl:w-[520px] shrink-0 flex-col bg-brand-navy relative overflow-hidden">

        {/* Subtle radial glow blobs */}
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute -top-32 -right-32 w-96 h-96 rounded-full bg-white/5 blur-3xl" />
          <div className="absolute top-1/2 -left-24 w-72 h-72 rounded-full bg-white/[0.03] blur-3xl" />
          <div className="absolute -bottom-32 right-0 w-80 h-80 rounded-full bg-blue-400/10 blur-3xl" />
        </div>

        {/* Dot-grid texture */}
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.04]"
          style={{
            backgroundImage: 'radial-gradient(circle, #fff 1px, transparent 1px)',
            backgroundSize: '24px 24px',
          }}
        />

        <div className="relative z-10 flex flex-col h-full p-10">

          {/* Logo on white pill */}
          <div className="bg-white rounded-2xl px-4 py-3 inline-flex items-center self-start shadow-lg shadow-black/10">
            {logoError ? (
              <div className="flex items-center gap-2">
                <Globe size={18} className="text-brand-navy" />
                <span className="font-bold text-[14px] tracking-tight text-brand-navy">GlobauxSource</span>
              </div>
            ) : (
              <div className="relative h-9 w-36">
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

          {/* Headline */}
          <div className="mt-auto">
            <h1 className="text-[34px] font-bold text-white leading-tight tracking-tight">
              Your Bookings, Your Commissions,
              <br />
              <span className="bg-gradient-to-r from-blue-300 to-cyan-300 bg-clip-text text-transparent">
                One Place
              </span>
            </h1>
            <p className="text-white/60 text-[14px] mt-4 leading-relaxed max-w-[340px]">
              Track every program from booking to payout. See your numbers, your clients,
              and what you&apos;ve earned.
            </p>

            {/* Feature list */}
            <ul className="mt-8 space-y-3">
              {features.map((f) => (
                <li key={f} className="flex items-center gap-3">
                  <CheckCircle2 size={15} className="text-cyan-300 shrink-0" />
                  <span className="text-white/70 text-[13px]">{f}</span>
                </li>
              ))}
            </ul>

            {/* Stat cards */}
            <div className="mt-10 grid grid-cols-3 gap-3">
              {highlights.map(({ icon: Icon, value, label, color }) => (
                <div
                  key={label}
                  className="rounded-xl bg-white/[0.06] border border-white/[0.10] p-4
                    hover:bg-white/[0.10] hover:border-white/[0.16] hover:scale-[1.03]
                    active:scale-[0.98]
                    transition-all duration-200 cursor-default"
                >
                  <Icon size={16} className={clsx(color, 'mb-2')} />
                  <p className="text-white font-bold text-[18px] leading-none">{value}</p>
                  <p className="text-white/40 text-[11px] mt-1.5 leading-tight">{label}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Footer */}
          <p className="mt-10 text-white/30 text-[11px]">
            © 2026 GlobauxSource Inc. All rights reserved.
          </p>
        </div>
      </div>

      {/* ── Right: Form panel ── */}
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-[400px]">

          {/* Mobile logo */}
          <div className="flex items-center gap-2.5 mb-10 lg:hidden">
            <div className="relative h-10 w-36">
              <Image
                src="/logo.png"
                alt="GlobauxSource"
                fill
                className="object-contain"
              />
            </div>
          </div>

          {/* Heading */}
          <div className="mb-8">
            <h2 className="text-[26px] font-bold text-brand-navy tracking-tight">Welcome back</h2>
            <p className="text-slate-500 text-[14px] mt-1.5">Sign in to your account to continue</p>
          </div>

          {/* Form card */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-7">
            <form onSubmit={handleSubmit} className="space-y-4" noValidate>

              {/* Error banner */}
              {error && (
                <div data-testid="login-error" className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-3">
                  <AlertCircle size={15} className="text-red-500 mt-0.5 shrink-0" />
                  <p className="text-[13px] text-red-700 leading-snug">{error}</p>
                </div>
              )}

              {/* Username */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
                  Username
                </label>
                <div className="relative">
                  <User size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                  <input
                    type="text"
                    required
                    maxLength={128}
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Enter your username"
                    data-testid="login-username"
                    autoComplete="username"
                    className="w-full pl-10 pr-4 h-11 text-[14px] border border-slate-200 rounded-xl
                      bg-slate-50/60 placeholder-slate-400 text-slate-800
                      hover:border-brand-navy/30 hover:bg-white
                      focus:bg-white focus:border-brand-navy/40 focus:outline-none focus:ring-2 focus:ring-brand-navy/10
                      transition-all duration-150"
                  />
                </div>
              </div>

              {/* Password */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                    Password
                  </label>
                  <Link
                    href="/forgot-password"
                    className="text-[12px] text-brand-navy/70 hover:text-brand-navy font-medium transition-colors duration-150"
                  >
                    Forgot password?
                  </Link>
                </div>
                <div className="relative">
                  <Lock size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                  <input
                    type={showPw ? 'text' : 'password'}
                    required
                    maxLength={128}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••"
                    data-testid="login-password"
                    autoComplete="current-password"
                    className="w-full pl-10 pr-11 h-11 text-[14px] border border-slate-200 rounded-xl
                      bg-slate-50/60 placeholder-slate-400 text-slate-800
                      hover:border-brand-navy/30 hover:bg-white
                      focus:bg-white focus:border-brand-navy/40 focus:outline-none focus:ring-2 focus:ring-brand-navy/10
                      transition-all duration-150"
                  />
                  <button
                    type="button"
                    aria-label={showPw ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPw((p) => !p)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2
                      text-slate-400 hover:text-brand-navy
                      transition-colors duration-150 p-0.5 rounded"
                  >
                    {showPw ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              {/* Remember me */}
              <label className="flex items-center gap-2.5 cursor-pointer select-none group">
                <div className="relative">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(e) => setRemember(e.target.checked)}
                    data-testid="login-remember"
                    className="sr-only"
                  />
                  <div
                    className={clsx(
                      'w-4 h-4 rounded border-2 flex items-center justify-center transition-all duration-150',
                      remember
                        ? 'bg-brand-navy border-brand-navy'
                        : 'border-slate-300 bg-white group-hover:border-brand-navy/40'
                    )}
                  >
                    {remember && (
                      <svg width="9" height="7" viewBox="0 0 9 7" fill="none">
                        <path d="M1 3.5L3.5 6L8 1" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    )}
                  </div>
                </div>
                <span className="text-[13px] text-slate-600 group-hover:text-slate-800 transition-colors duration-150">
                  Keep me signed in for 30 days
                </span>
              </label>

              {/* Submit */}
              <button
                type="submit"
                disabled={loading}
                data-testid="login-submit"
                className="w-full h-11 mt-1 bg-brand-navy text-white font-semibold text-[14px] rounded-xl
                  hover:bg-brand-navy/90 active:bg-brand-navy/80 active:scale-[0.98]
                  disabled:opacity-60 disabled:cursor-not-allowed disabled:active:scale-100
                  transition-all duration-150 flex items-center justify-center gap-2
                  shadow-md shadow-brand-navy/20 hover:shadow-lg hover:shadow-brand-navy/25
                  focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-navy/50 focus-visible:ring-offset-2"
              >
                {loading ? (
                  <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <>
                    Sign in
                    <ArrowRight size={15} className="transition-transform duration-150 group-hover:translate-x-0.5" />
                  </>
                )}
              </button>

            </form>
          </div>

        </div>
      </div>
    </div>
  )
}
