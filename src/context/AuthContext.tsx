'use client'

import { createContext, useContext, useState, useEffect, useRef, ReactNode } from 'react'
import {
  getStoredAuth,
  setStoredAuth,
  clearStoredAuth,
  syncAuthCookie,
  StoredUser,
  API_BASE,
} from '@/lib/auth'

interface AuthExtra {
  modules?: unknown[]
  permissions?: string[]
}

interface AuthContextType {
  user: StoredUser | null
  token: string | null
  isLoading: boolean
  login: (token: string, user: StoredUser, persist: boolean, extra?: AuthExtra) => void
  logout: () => void
  updateUser: (user: StoredUser) => void
  hasPermission: (permission: string) => boolean
  isSuperAdmin: boolean
  isAdmin: boolean
  isAssociate: boolean
  permissionsError: string | null
  retryPermissions: () => void
  passwordExpired: boolean
  clearPasswordExpired: () => void
}

const AuthContext = createContext<AuthContextType | null>(null)

function roleSlugs(user: StoredUser | null): string[] {
  const roles = (user?.roles as { slug?: string }[] | undefined) ?? []
  return roles.map((r) => r.slug).filter((s): s is string => !!s)
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<StoredUser | null>(null)
  const [token, setToken] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [permissions, setPermissions] = useState<string[]>([])
  const [permissionsError, setPermissionsError] = useState<string | null>(null)
  const [passwordExpired, setPasswordExpired] = useState(false)
  const originalFetch = useRef<typeof window.fetch | null>(null)

  async function fetchPermissions(authToken: string) {
    try {
      const res = await fetch(`${API_BASE}/api/auth/me`, {
        headers: { Authorization: `Bearer ${authToken}` },
      })
      if (!res.ok) {
        setPermissionsError('Failed to load permissions.')
        return
      }
      const data = await res.json()
      const freshUser: StoredUser | undefined = data?.user
      if (freshUser) {
        setUser(freshUser)
        setStoredAuth(authToken, freshUser, true)
      }
      setPermissions(Array.isArray(data?.permissions) ? data.permissions : [])
      setPermissionsError(null)
    } catch {
      setPermissionsError('Failed to load permissions.')
    }
  }

  useEffect(() => {
    async function validateStoredToken() {
      const stored = getStoredAuth()
      if (!stored) {
        setIsLoading(false)
        return
      }

      try {
        const res = await fetch(`${API_BASE}/api/auth/me`, {
          headers: { Authorization: `Bearer ${stored.token}` },
        })

        if (res.ok) {
          const data = await res.json()
          const freshUser: StoredUser = data?.user ?? data ?? stored.user
          setToken(stored.token)
          setUser(freshUser)
          setPermissions(Array.isArray(data?.permissions) ? data.permissions : [])
          syncAuthCookie()
        } else {
          // Token invalid or expired — clear everything and redirect to login
          clearStoredAuth()
        }
      } catch {
        // Network error — restore from storage so offline users aren't locked out,
        // but flag that permissions specifically could not be (re)confirmed.
        setToken(stored.token)
        setUser(stored.user)
        setPermissionsError('Failed to load permissions.')
        syncAuthCookie()
      } finally {
        setIsLoading(false)
      }
    }

    validateStoredToken()
  }, [])

  // Intercept fetch globally — log out on any non-auth 401
  useEffect(() => {
    originalFetch.current = window.fetch.bind(window)

    window.fetch = async function (...args) {
      const res = await originalFetch.current!(...args)
      if (res.status === 401) {
        const url = typeof args[0] === 'string'
          ? args[0]
          : args[0] instanceof URL
            ? args[0].href
            : (args[0] as Request).url
        if (!url.includes('/auth/')) {
          window.dispatchEvent(new Event('auth:expired'))
        }
      }
      return res
    }

    return () => {
      if (originalFetch.current) window.fetch = originalFetch.current
    }
  }, [])

  // Log out when a 401 is detected
  useEffect(() => {
    function onExpired() {
      setToken(null)
      setUser(null)
      clearStoredAuth()
    }
    window.addEventListener('auth:expired', onExpired)
    return () => window.removeEventListener('auth:expired', onExpired)
  }, [])

  // A password that expired mid-session (e.g. an admin-forced reset) is signalled
  // by dispatching this event from wherever the 403 is first observed.
  useEffect(() => {
    function onPasswordExpired() {
      setPasswordExpired(true)
    }
    window.addEventListener('auth:password-expired', onPasswordExpired)
    return () => window.removeEventListener('auth:password-expired', onPasswordExpired)
  }, [])

  // Log out when token is removed from storage in another tab
  useEffect(() => {
    function onStorage(e: StorageEvent) {
      if (e.key === 'gs_token' && !e.newValue) {
        setToken(null)
        setUser(null)
        clearStoredAuth()
      }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  function login(tok: string, usr: StoredUser, persist: boolean, extra?: AuthExtra) {
    setToken(tok)
    setUser(usr)
    setStoredAuth(tok, usr, persist)
    setPermissions(Array.isArray(extra?.permissions) ? extra!.permissions! : [])
    setPermissionsError(null)
    setPasswordExpired(false)
  }

  function logout() {
    setToken(null)
    setUser(null)
    setPermissions([])
    setPasswordExpired(false)
    clearStoredAuth()
  }

  function updateUser(usr: StoredUser) {
    setUser(usr)
    if (token) setStoredAuth(token, usr, true)
  }

  function hasPermission(permission: string): boolean {
    return permissions.includes(permission)
  }

  function retryPermissions() {
    if (token) fetchPermissions(token)
  }

  function clearPasswordExpired() {
    setPasswordExpired(false)
  }

  const slugs = roleSlugs(user)
  const isSuperAdmin = slugs.includes('super-admin')
  const isAdmin = isSuperAdmin || slugs.includes('admin')
  const isAssociate = slugs.includes('associate')

  return (
    <AuthContext.Provider value={{
      user, token, isLoading, login, logout, updateUser,
      hasPermission, isSuperAdmin, isAdmin, isAssociate,
      permissionsError, retryPermissions,
      passwordExpired, clearPasswordExpired,
    }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
