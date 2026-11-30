const TOKEN_KEY = 'gs_token'
const USER_KEY = 'gs_user'

function setAuthCookie(token: string, persist: boolean) {
  if (typeof document === 'undefined') return
  // Always set a max-age so the cookie survives browser close.
  // "Remember me" → 30 days; default session → 1 day.
  const maxAge = persist ? 60 * 60 * 24 * 30 : 60 * 60 * 24
  document.cookie = `${TOKEN_KEY}=${token}; path=/; max-age=${maxAge}; SameSite=Lax`
}

function clearAuthCookie() {
  if (typeof document === 'undefined') return
  document.cookie = `${TOKEN_KEY}=; path=/; max-age=0; SameSite=Lax`
}

export function syncAuthCookie() {
  if (typeof document === 'undefined') return
  const token = localStorage.getItem(TOKEN_KEY)
  if (token) {
    // Re-apply cookie with original duration; persist flag is unknown here so use 1-day default
    document.cookie = `${TOKEN_KEY}=${token}; path=/; max-age=${60 * 60 * 24}; SameSite=Lax`
  } else {
    clearAuthCookie()
  }
}

export interface UserRole {
  id: number
  name: string
  slug: string
  description?: string
  is_active?: boolean
}

export interface StoredUser {
  // The API (UserResource) sends first_name/last_name, never a combined `name` —
  // it's kept here only because some legacy/test fixtures set it directly.
  name?: string
  first_name?: string
  last_name?: string
  username?: string
  email: string
  roles?: UserRole[]
  [key: string]: unknown
}

// Every user (admin or associate) comes back from the API as first_name/last_name,
// not a combined `name` — reading `user.name` directly silently falls through to
// whatever caller-provided fallback and never reflects who's actually logged in.
export function getUserDisplayName(user?: StoredUser | null): string {
  if (!user) return ''
  const full = [user.first_name, user.last_name].filter(Boolean).join(' ').trim()
  return full || user.name || user.username || ''
}

export function getUserInitials(user?: StoredUser | null): string {
  const name = getUserDisplayName(user)
  if (!name) return ''
  return name.split(' ').filter(Boolean).map(n => n[0]).join('').slice(0, 2).toUpperCase()
}

export function getStoredAuth(): { token: string; user: StoredUser } | null {
  if (typeof window === 'undefined') return null
  const token =
    localStorage.getItem(TOKEN_KEY) ?? sessionStorage.getItem(TOKEN_KEY)
  const userStr =
    localStorage.getItem(USER_KEY) ?? sessionStorage.getItem(USER_KEY)
  if (!token) return null
  try {
    return { token, user: userStr ? JSON.parse(userStr) : { name: 'Admin', email: '' } }
  } catch {
    return null
  }
}

export function setStoredAuth(token: string, user: StoredUser, persist: boolean) {
  // Always use localStorage so the session survives browser close.
  // "Remember me" only controls the cookie duration.
  sessionStorage.removeItem(TOKEN_KEY)
  sessionStorage.removeItem(USER_KEY)
  localStorage.setItem(TOKEN_KEY, token)
  localStorage.setItem(USER_KEY, JSON.stringify(user))
  setAuthCookie(token, persist)
}

export function clearStoredAuth() {
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(USER_KEY)
  sessionStorage.removeItem(TOKEN_KEY)
  sessionStorage.removeItem(USER_KEY)
  clearAuthCookie()
}

export function getToken(): string | null {
  if (typeof window === 'undefined') return null
  return localStorage.getItem(TOKEN_KEY) ?? sessionStorage.getItem(TOKEN_KEY)
}

// Holds the username of a login attempt rejected for an expired password,
// so /password-expired can complete the reset before a session exists.
const PENDING_RESET_KEY = 'gs_pwd_reset_username'

export function setPendingPasswordReset(username: string) {
  if (typeof window === 'undefined') return
  sessionStorage.setItem(PENDING_RESET_KEY, username)
}

export function getPendingPasswordReset(): string | null {
  if (typeof window === 'undefined') return null
  return sessionStorage.getItem(PENDING_RESET_KEY)
}

export function clearPendingPasswordReset() {
  if (typeof window === 'undefined') return
  sessionStorage.removeItem(PENDING_RESET_KEY)
}

export const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? ''
