'use client'

import { useEffect, useState } from 'react'
import { User, Mail, Lock, Briefcase, AlertCircle, Check } from 'lucide-react'
import clsx from 'clsx'
import { API_BASE, getToken } from '@/lib/auth'
import { useAuth } from '@/context/AuthContext'
import type { ApiUser, UserStatus } from './UserModal'

interface ApiRole {
  id: number
  name: string
  slug: string
}

interface Props {
  user?: ApiUser | null
  onSuccess: (user: ApiUser) => void
  onCancel: () => void
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/

const inputCls = 'w-full pl-8 pr-3 h-9 text-[13px] border border-slate-200 rounded-lg bg-slate-50/50 focus:bg-white focus:border-blue-300 focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all'
const selectCls = 'w-full pl-8 pr-3 h-9 text-[13px] border border-slate-200 rounded-lg bg-slate-50/50 focus:bg-white focus:border-blue-300 focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all appearance-none'
const labelCls = 'block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5'

function PasswordChecklist({ password }: { password: string }) {
  const rules = [
    { label: 'At least 8 characters', met: password.length >= 8 },
    { label: 'One uppercase letter', met: /[A-Z]/.test(password) },
    { label: 'One number', met: /\d/.test(password) },
    { label: 'One special character', met: /[^A-Za-z0-9]/.test(password) },
  ]
  return (
    <ul className="mt-1.5 space-y-0.5">
      {rules.map(r => (
        <li
          key={r.label}
          className={clsx('flex items-center gap-1.5 text-[11px]', r.met ? 'text-emerald-600' : 'text-slate-400')}
        >
          <Check size={11} className={r.met ? 'opacity-100' : 'opacity-30'} />
          {r.label}
        </li>
      ))}
    </ul>
  )
}

export default function UserForm({ user, onSuccess, onCancel }: Props) {
  const isEdit = user != null
  const { user: currentUser, isSuperAdmin } = useAuth()

  const [firstName, setFirstName] = useState(user?.first_name ?? '')
  const [lastName, setLastName] = useState(user?.last_name ?? '')
  const [username, setUsername] = useState(user?.username ?? '')
  const [email, setEmail] = useState(user?.email ?? '')
  const [emailTouched, setEmailTouched] = useState(false)
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [status, setStatus] = useState<UserStatus>(user?.status ?? 'active')
  const [roleId, setRoleId] = useState<string>(user?.role_id == null ? '' : String(user.role_id))

  const [roles, setRoles] = useState<ApiRole[]>([])
  const [rolesLoading, setRolesLoading] = useState(true)

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [passwordError, setPasswordError] = useState<string | null>(null)

  const editingSelf = isEdit && currentUser != null && (currentUser as { id?: number }).id === user!.id
  const roleLocked = editingSelf && !isSuperAdmin

  useEffect(() => {
    async function fetchRoles() {
      setRolesLoading(true)
      try {
        const token = getToken()
        const res = await fetch(`${API_BASE}/api/roles`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        })
        const data = await res.json().catch(() => ({}))
        const list: ApiRole[] = Array.isArray(data) ? data : (data.roles ?? data.data ?? [])
        setRoles(list)
      } catch {
        setRoles([])
      } finally {
        setRolesLoading(false)
      }
    }
    fetchRoles()
  }, [])

  const visibleRoles = roles.filter(r => isSuperAdmin || (r.slug !== 'admin' && r.slug !== 'super-admin'))

  const emailValid = EMAIL_REGEX.test(email.trim())

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setPasswordError(null)

    if (!emailValid) {
      setError('Please enter a valid Email address.')
      return
    }

    if (!isEdit && !password) {
      setPasswordError('Password is required.')
      return
    }
    if (password) {
      if (!PASSWORD_REGEX.test(password)) {
        setPasswordError('Password does not meet the requirements.')
        return
      }
      if (password !== confirmPassword) {
        setPasswordError('Passwords do not match.')
        return
      }
    }

    setLoading(true)
    const body: Record<string, unknown> = {
      first_name: firstName,
      last_name: lastName,
      username,
      email,
      status,
      role_id: roleId === '' ? undefined : Number(roleId),
    }
    if (password) body.password = password

    try {
      const token = getToken()
      const url = isEdit ? `${API_BASE}/api/users/${user!.id}` : `${API_BASE}/api/users`
      const res = await fetch(url, {
        method: isEdit ? 'PUT' : 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(body),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data?.message ?? `Failed to ${isEdit ? 'update' : 'create'} user.`)
        setPassword('')
        setConfirmPassword('')
        return
      }
      onSuccess(data.user ?? data)
    } catch {
      setError('Unable to reach the server. Please try again.')
      setPassword('')
      setConfirmPassword('')
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {error && (
        <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-3">
          <AlertCircle size={14} className="text-red-500 mt-0.5 shrink-0" />
          <p data-testid="user-error" className="text-[13px] text-red-700 leading-snug">{error}</p>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={labelCls}>First Name <span className="text-red-400">*</span></label>
          <div className="relative">
            <User size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              data-testid="user-first_name"
              required
              type="text"
              value={firstName}
              onChange={e => setFirstName(e.target.value)}
              placeholder="Jane"
              className={inputCls}
            />
          </div>
        </div>
        <div>
          <label className={labelCls}>Last Name <span className="text-red-400">*</span></label>
          <div className="relative">
            <User size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              data-testid="user-last_name"
              required
              type="text"
              value={lastName}
              onChange={e => setLastName(e.target.value)}
              placeholder="Smith"
              className={inputCls}
            />
          </div>
        </div>
      </div>

      <div>
        <label className={labelCls}>Username <span className="text-red-400">*</span></label>
        <div className="relative">
          <User size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            data-testid="user-username"
            required
            type="text"
            value={username}
            onChange={e => setUsername(e.target.value)}
            placeholder="jsmith"
            className={inputCls}
          />
        </div>
      </div>

      <div>
        <label className={labelCls}>Email <span className="text-red-400">*</span></label>
        <div className="relative">
          <Mail size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            data-testid="user-email"
            required
            type="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            onBlur={() => setEmailTouched(true)}
            placeholder="jane@globauxsource.com"
            className={clsx(inputCls, emailTouched && !emailValid && 'border-red-300 focus:border-red-400 focus:ring-red-100')}
          />
        </div>
        {emailTouched && !emailValid && (
          <p data-testid="user-email-error" className="mt-1 text-[11px] text-red-500">Enter a valid email address</p>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={labelCls}>{isEdit ? 'New Password' : 'Password'} {!isEdit && <span className="text-red-400">*</span>}</label>
          <div className="relative">
            <Lock size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              data-testid="user-password"
              required={!isEdit}
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder={isEdit ? 'Leave blank to keep current' : 'Min 8 characters'}
              className={inputCls}
            />
          </div>
        </div>
        <div>
          <label className={labelCls}>Confirm Password {!isEdit && <span className="text-red-400">*</span>}</label>
          <div className="relative">
            <Lock size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              data-testid="user-confirm_password"
              required={!isEdit}
              type="password"
              value={confirmPassword}
              onChange={e => setConfirmPassword(e.target.value)}
              placeholder="Repeat password"
              className={inputCls}
            />
          </div>
        </div>
      </div>

      {password && <PasswordChecklist password={password} />}
      {passwordError && (
        <p data-testid="user-password-error" className="text-[12px] text-red-500">{passwordError}</p>
      )}

      <div>
        <label className={labelCls}>Role</label>
        <div className="relative">
          <Briefcase size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <select
            data-testid="user-role"
            value={roleId}
            onChange={e => setRoleId(e.target.value)}
            disabled={rolesLoading || roleLocked}
            className={clsx(selectCls, (rolesLoading || roleLocked) && 'opacity-60 cursor-not-allowed')}
          >
            <option value="">— Select —</option>
            {visibleRoles.map(r => (
              <option key={r.id} value={r.id}>{r.name}</option>
            ))}
          </select>
        </div>
        {roleLocked && (
          <p className="mt-1 text-[11px] text-amber-600">You cannot change your own role.</p>
        )}
      </div>

      <div>
        <label className={labelCls}>Status</label>
        <div className="flex gap-2">
          {(['active', 'inactive'] as UserStatus[]).map(s => (
            <button
              key={s}
              type="button"
              data-testid={`user-status-${s}`}
              onClick={() => setStatus(s)}
              className={clsx(
                'flex-1 h-9 rounded-lg text-[12px] font-medium border transition-all capitalize',
                status === s
                  ? s === 'active'
                    ? 'bg-emerald-600 border-emerald-600 text-white'
                    : 'bg-slate-500 border-slate-500 text-white'
                  : 'bg-white border-slate-200 text-slate-500 hover:border-slate-300'
              )}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
        <button
          type="button"
          data-testid="user-cancel"
          onClick={onCancel}
          disabled={loading}
          className="px-5 h-10 text-[13px] font-medium text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-100 transition-all disabled:opacity-60"
        >
          Cancel
        </button>
        <button
          type="submit"
          data-testid="user-submit"
          disabled={loading}
          className="flex items-center gap-2 px-6 h-10 bg-blue-600 hover:bg-blue-700 text-white text-[13px] font-semibold rounded-lg shadow-sm shadow-blue-200 transition-all disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {loading && (
            <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          )}
          {isEdit ? 'Save Changes' : 'Add User'}
        </button>
      </div>
    </form>
  )
}
