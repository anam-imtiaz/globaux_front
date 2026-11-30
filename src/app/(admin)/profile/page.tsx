'use client'

import React, { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import {
  User, Shield, Camera, Save, Eye, EyeOff, Check, X,
  Mail, AtSign,
} from 'lucide-react'
import clsx from 'clsx'
import { useAuth } from '@/context/AuthContext'
import { API_BASE, getUserDisplayName } from '@/lib/auth'
import { isValidEmail, EMAIL_ERROR_MESSAGE } from '@/lib/email'

// ─── Tabs config ──────────────────────────────────────────────────────────────

const TABS = [
  { id: 'profile' as const, label: 'Profile', icon: User },
  { id: 'security' as const, label: 'Security', icon: Shield },
]

type Tab = 'profile' | 'security'

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function ProfilePage() {
  const { user, token, updateUser } = useAuth()

  const [tab, setTab] = useState<Tab>('profile')
  const [showPw, setShowPw] = useState(false)
  const [saved, setSaved] = useState(false)
  const [pwSaving, setPwSaving] = useState(false)
  const [pwSaveError, setPwSaveError] = useState<string | null>(null)

  const [profileForm, setProfileForm] = useState({ first_name: '', last_name: '', username: '', email: '' })
  const [profileEmailTouched, setProfileEmailTouched] = useState(false)
  const [profileLoading, setProfileLoading] = useState(false)
  const [profileSaving, setProfileSaving] = useState(false)
  const [profileSaved, setProfileSaved] = useState(false)
  const [profileError, setProfileError] = useState<string | null>(null)
  const [avatarUrl, setAvatarUrl] = useState<string>((user?.profile_picture as string) ?? '')
  const [avatarFile, setAvatarFile] = useState<File | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [currentPw, setCurrentPw] = useState('')
  const [newPw, setNewPw] = useState('')
  const [confirmPw, setConfirmPw] = useState('')
  const [showNewPw, setShowNewPw] = useState(false)
  const [showConfirmPw, setShowConfirmPw] = useState(false)

  const pwRules = [
    { label: 'At least 8 characters', pass: newPw.length >= 8 },
    { label: 'One uppercase letter',  pass: /[A-Z]/.test(newPw) },
    { label: 'One number',            pass: /[0-9]/.test(newPw) },
    { label: 'One special character', pass: /[^A-Za-z0-9]/.test(newPw) },
  ]
  const newPwTouched = newPw.length > 0
  const confirmTouched = confirmPw.length > 0
  const passwordsMatch = newPw === confirmPw

  async function save() {
    setPwSaveError(null)
    if (!currentPw) {
      setPwSaveError('Enter your current password.')
      return
    }
    if (!pwRules.every((r) => r.pass)) {
      setPwSaveError('New password does not meet the requirements.')
      return
    }
    if (!passwordsMatch) {
      setPwSaveError('Passwords do not match.')
      return
    }
    setPwSaving(true)
    try {
      const res = await fetch(`${API_BASE}/api/auth/change-password`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          current_password: currentPw,
          password: newPw,
          password_confirmation: confirmPw,
        }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error((err as { message?: string }).message ?? 'Failed to update password.')
      }
      setCurrentPw('')
      setNewPw('')
      setConfirmPw('')
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
    } catch (err) {
      setPwSaveError(err instanceof Error ? err.message : 'Failed to update password.')
    } finally {
      setPwSaving(false)
    }
  }

  useEffect(() => {
    if (user?.profile_picture && !avatarFile) setAvatarUrl(user.profile_picture as string)
  }, [user?.profile_picture, avatarFile])

  useEffect(() => {
    if (tab !== 'profile') return
    let cancelled = false
    setProfileLoading(true)
    setProfileError(null)
    fetch(`${API_BASE}/api/auth/me`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then((res) => {
        if (!res.ok) throw new Error('Failed to load profile')
        return res.json()
      })
      .then((data) => {
        if (cancelled) return
        const p = data?.user ?? data
        if (!p || !p.email) throw new Error('Profile not found')
        setProfileForm({
          first_name: p.first_name ?? '',
          last_name:  p.last_name  ?? '',
          username:   p.username   ?? '',
          email:      p.email,
        })
        setAvatarUrl(p.profile_picture ?? '')
      })
      .catch(() => { if (!cancelled) setProfileError('Could not load profile. Please try again.') })
      .finally(() => { if (!cancelled) setProfileLoading(false) })

    return () => { cancelled = true }
  }, [tab, token])

  function handleAvatarChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setAvatarFile(file)
    const reader = new FileReader()
    reader.onload = () => setAvatarUrl(reader.result as string)
    reader.readAsDataURL(file)
    e.target.value = ''
  }

  async function saveProfile() {
    if (profileSaving) return
    setProfileError(null)
    if (!isValidEmail(profileForm.email)) {
      setProfileError('Please enter a valid Email address.')
      return
    }
    setProfileSaving(true)
    try {
      let body: BodyInit
      const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {}

      if (avatarFile) {
        const fd = new FormData()
        fd.append('first_name', profileForm.first_name)
        fd.append('last_name',  profileForm.last_name)
        fd.append('username',   profileForm.username)
        fd.append('email',      profileForm.email)
        fd.append('profile_picture', avatarFile, avatarFile.name)
        body = fd
      } else {
        headers['Content-Type'] = 'application/json'
        body = JSON.stringify({
          first_name: profileForm.first_name,
          last_name:  profileForm.last_name,
          username:   profileForm.username,
          email:      profileForm.email,
        })
      }

      const res = await fetch(`${API_BASE}/api/auth/profile`, {
        method: 'POST',
        headers,
        body,
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error((err as { message?: string }).message ?? 'Failed to save profile')
      }
      const data = await res.json()
      const updated = data?.user ?? data
      const newAvatarUrl = updated.profile_picture ?? avatarUrl
      updateUser({
        first_name:      updated.first_name ?? profileForm.first_name,
        last_name:       updated.last_name  ?? profileForm.last_name,
        username:        updated.username   ?? profileForm.username,
        email:           updated.email      ?? profileForm.email,
        name:            `${updated.first_name ?? profileForm.first_name} ${updated.last_name ?? profileForm.last_name}`.trim(),
        profile_picture: newAvatarUrl,
      })
      setAvatarUrl(newAvatarUrl)
      setAvatarFile(null)
      setProfileSaved(true)
      setTimeout(() => setProfileSaved(false), 2000)
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Failed to save profile')
    } finally {
      setProfileSaving(false)
    }
  }

  return (
    <div className="p-6">
      <div className="mb-6">
        <h2 className="text-xl font-bold text-slate-900 tracking-tight">Profile</h2>
        <p className="text-[13px] text-slate-500 mt-0.5">Manage your personal information and security</p>
      </div>

      <div className="flex gap-6 items-start">

        {/* Sidebar tabs */}
        <aside className="w-44 shrink-0 bg-white rounded-xl border border-slate-200/60 shadow-sm p-1.5">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              data-testid={`settings-tab-${id}`}
              className={clsx(
                'w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-[13px] font-medium transition-all text-left',
                tab === id
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              )}
            >
              <Icon size={15} />
              {label}
            </button>
          ))}
        </aside>

        {/* Content panels */}
        <div className="flex-1 min-w-0 space-y-4">

          {/* ── Profile ── */}
          {tab === 'profile' && (
            <div className="bg-white rounded-xl border border-slate-200/60 shadow-sm p-6">
              <h3 className="text-[15px] font-semibold text-slate-800 mb-5">Profile Information</h3>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleAvatarChange}
                data-testid="profile-avatar-input"
              />

              <div className="flex items-center gap-4 p-4 bg-slate-50 rounded-xl mb-5">
                <div className="relative shrink-0">
                  <div className="relative w-16 h-16 rounded-xl bg-blue-600 flex items-center justify-center shadow-md overflow-hidden">
                    {avatarUrl ? (
                      <Image src={avatarUrl} alt="avatar" fill sizes="64px" className="object-cover" />
                    ) : (
                      <span className="text-white text-xl font-bold">
                        {((profileForm.first_name?.[0] ?? '') + (profileForm.last_name?.[0] ?? '')).toUpperCase() || 'AU'}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="absolute -bottom-1 -right-1 w-6 h-6 bg-white border border-slate-200 rounded-lg flex items-center justify-center hover:bg-slate-50 shadow-sm"
                  >
                    <Camera size={11} className="text-slate-500" />
                  </button>
                </div>
                <div>
                  <p className="text-[14px] font-semibold text-slate-800">
                    {`${profileForm.first_name} ${profileForm.last_name}`.trim() || getUserDisplayName(user) || 'User'}
                  </p>
                  <p className="text-[12px] text-slate-500 mt-0.5">{profileForm.email || user?.email || ''}</p>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="text-[12px] text-blue-600 hover:text-blue-700 mt-1.5 font-medium"
                  >
                    {avatarFile ? 'Photo selected — save to upload' : 'Change photo'}
                  </button>
                </div>
              </div>

              <div className={clsx('grid grid-cols-1 sm:grid-cols-2 gap-4', profileLoading && 'opacity-50 pointer-events-none')}>
                {([
                  { label: 'First Name', key: 'first_name', icon: User },
                  { label: 'Last Name',  key: 'last_name',  icon: User },
                  { label: 'Username',   key: 'username',   icon: AtSign, full: true },
                  { label: 'Email',      key: 'email',      icon: Mail,   full: true },
                ] as { label: string; key: keyof typeof profileForm; icon: React.ElementType; full?: boolean }[]).map(({ label, key, icon: Icon, full }) => (
                  <div key={key} className={full ? 'sm:col-span-2' : ''}>
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5">{label}</label>
                    <div className="relative">
                      <Icon size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                      <input
                        type={key === 'email' ? 'email' : 'text'}
                        value={profileForm[key]}
                        onChange={(e) => setProfileForm((p) => ({ ...p, [key]: e.target.value }))}
                        onBlur={() => { if (key === 'email') setProfileEmailTouched(true) }}
                        maxLength={key === 'email' ? 255 : key === 'username' ? 50 : 100}
                        data-testid={`profile-${key}`}
                        className={clsx(
                          'w-full pl-8 pr-3 h-9 text-[13px] border rounded-lg bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 transition-all',
                          key === 'email' && profileEmailTouched && !isValidEmail(profileForm.email)
                            ? 'border-red-300 focus:border-red-400 focus:ring-red-100'
                            : 'border-slate-200 focus:border-blue-300 focus:ring-blue-100'
                        )}
                      />
                      {key === 'email' && profileEmailTouched && !isValidEmail(profileForm.email) && (
                        <p className="mt-1.5 text-[11px] text-red-500">{EMAIL_ERROR_MESSAGE}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {profileError && (
                <p data-testid="profile-error" className="mt-3 text-[12px] text-red-500">{profileError}</p>
              )}

              <div className="flex justify-end mt-4 pt-4 border-t border-slate-100">
                <button
                  onClick={saveProfile}
                  disabled={profileSaving || profileLoading}
                  data-testid="profile-save"
                  className={clsx(
                    'flex items-center gap-2 px-5 h-9 rounded-lg text-[13px] font-semibold transition-all',
                    profileSaved
                      ? 'bg-emerald-500 text-white'
                      : 'bg-blue-600 hover:bg-blue-700 text-white shadow-sm shadow-blue-200',
                    (profileSaving || profileLoading) && 'opacity-60 cursor-not-allowed'
                  )}
                >
                  <Save size={14} />
                  {profileSaved ? 'Saved!' : profileSaving ? 'Saving…' : 'Save changes'}
                </button>
              </div>
            </div>
          )}

          {/* ── Security ── */}
          {tab === 'security' && (
            <div className="space-y-4">
              <div className="bg-white rounded-xl border border-slate-200/60 shadow-sm p-6">
                <h3 className="text-[15px] font-semibold text-slate-800 mb-5">Change Password</h3>
                <div className="space-y-4 max-w-sm">
                  {/* Current password */}
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5">Current password</label>
                    <div className="relative">
                      <input
                        type={showPw ? 'text' : 'password'}
                        value={currentPw}
                        onChange={(e) => setCurrentPw(e.target.value)}
                        placeholder="••••••••"
                        maxLength={128}
                        data-testid="security-current-password"
                        className="w-full pl-3 pr-9 h-9 text-[13px] border border-slate-200 rounded-lg bg-slate-50/50 focus:bg-white focus:border-blue-300 focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPw((p) => !p)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors"
                      >
                        {showPw ? <EyeOff size={14} /> : <Eye size={14} />}
                      </button>
                    </div>
                  </div>

                  {/* New password */}
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5">New password</label>
                    <div className="relative">
                      <input
                        type={showNewPw ? 'text' : 'password'}
                        value={newPw}
                        onChange={(e) => setNewPw(e.target.value)}
                        placeholder="••••••••"
                        maxLength={128}
                        data-testid="security-new-password"
                        className="w-full pl-3 pr-9 h-9 text-[13px] border border-slate-200 rounded-lg bg-slate-50/50 focus:bg-white focus:border-blue-300 focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPw((p) => !p)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors"
                      >
                        {showNewPw ? <EyeOff size={14} /> : <Eye size={14} />}
                      </button>
                    </div>
                    {newPwTouched && (
                      <ul className="mt-2 space-y-1">
                        {pwRules.map((rule) => (
                          <li key={rule.label} className={clsx('flex items-center gap-1.5 text-[12px]', rule.pass ? 'text-emerald-600' : 'text-slate-400')}>
                            {rule.pass
                              ? <Check size={11} className="shrink-0" />
                              : <X size={11} className="shrink-0" />}
                            {rule.label}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {/* Confirm new password */}
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5">Confirm new password</label>
                    <div className="relative">
                      <input
                        type={showConfirmPw ? 'text' : 'password'}
                        value={confirmPw}
                        onChange={(e) => setConfirmPw(e.target.value)}
                        placeholder="••••••••"
                        maxLength={128}
                        data-testid="security-confirm-password"
                        className={clsx(
                          'w-full pl-3 pr-9 h-9 text-[13px] border rounded-lg bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 transition-all',
                          confirmTouched && !passwordsMatch
                            ? 'border-red-300 focus:border-red-300 focus:ring-red-100'
                            : 'border-slate-200 focus:border-blue-300 focus:ring-blue-100'
                        )}
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPw((p) => !p)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors"
                      >
                        {showConfirmPw ? <EyeOff size={14} /> : <Eye size={14} />}
                      </button>
                    </div>
                    {confirmTouched && (
                      <p className={clsx('mt-1.5 flex items-center gap-1 text-[12px]', passwordsMatch ? 'text-emerald-600' : 'text-red-500')}>
                        {passwordsMatch
                          ? <><Check size={11} className="shrink-0" /> Passwords match</>
                          : <><X size={11} className="shrink-0" /> Passwords don&apos;t match</>}
                      </p>
                    )}
                  </div>
                </div>
                {pwSaveError && (
                  <p data-testid="security-error" className="mt-3 text-[12px] text-red-500 max-w-sm">{pwSaveError}</p>
                )}
                <button
                  onClick={save}
                  disabled={pwSaving}
                  data-testid="security-save"
                  className={clsx(
                    'mt-4 flex items-center gap-2 px-4 h-9 rounded-lg text-[13px] font-semibold transition-all',
                    saved ? 'bg-emerald-500 text-white' : 'bg-blue-600 hover:bg-blue-700 text-white shadow-sm shadow-blue-200',
                    pwSaving && 'opacity-60 cursor-not-allowed'
                  )}
                >
                  <Shield size={13} />
                  {saved ? 'Updated!' : pwSaving ? 'Updating…' : 'Update password'}
                </button>
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  )
}
