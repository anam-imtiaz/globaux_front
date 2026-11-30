'use client'

import { useRouter } from 'next/navigation'
import { useRef, useState, useEffect } from 'react'
import { ChevronDown, LogOut, UserCircle, Shield, PanelLeft } from 'lucide-react'
import Link from 'next/link'
import clsx from 'clsx'
import { useAuth } from '@/context/AuthContext'
import { useSidebar } from '@/context/SidebarContext'
import { API_BASE, getToken, getUserDisplayName, getUserInitials } from '@/lib/auth'

export default function Header() {
  const router = useRouter()
  const { user, logout } = useAuth()
  const { toggle } = useSidebar()

  const displayName = getUserDisplayName(user)
  const firstName = displayName.split(' ')[0] || 'there'
  const initials = getUserInitials(user) || 'U'
  const primaryRole = user?.roles?.[0]?.name ?? 'User'

  const [open, setOpen] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)
  const dropdownRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    if (open) document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [open])

  async function handleLogout() {
    setLoggingOut(true)
    setOpen(false)
    try {
      const token = getToken()
      await fetch(`${API_BASE}/api/auth/logout`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
    } catch {
      // proceed with local logout even if API call fails
    } finally {
      logout()
      router.replace('/login')
    }
  }

  return (
    <header className="h-14 shrink-0 flex items-center justify-between px-6 bg-white border-b border-slate-200 z-30">

      <div className="flex items-center gap-3">
        <button
          onClick={toggle}
          title="Toggle sidebar"
          className="w-8 h-8 flex items-center justify-center rounded-lg
            text-slate-500 hover:text-brand-navy hover:bg-brand-navy/[0.07]
            active:bg-brand-navy/[0.13] active:scale-[0.93]
            transition-all duration-150
            focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-navy/40"
        >
          <PanelLeft size={16} />
        </button>
      </div>

      <div className="flex items-center gap-1.5">
        {/* Avatar + Dropdown */}
        <div className="relative" ref={dropdownRef}>
          <button
            onClick={() => setOpen((v) => !v)}
            className={clsx(
              'flex items-center gap-2 px-1.5 py-1 rounded-lg',
              'hover:bg-brand-navy/[0.07] active:bg-brand-navy/[0.13] active:scale-[0.97]',
              'transition-all duration-150',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-navy/40',
              'group',
              open && 'bg-brand-navy/[0.07]'
            )}
          >
            <div className="w-7 h-7 rounded-lg bg-brand-navy flex items-center justify-center
              group-hover:brightness-110 transition-all duration-150">
              <span className="text-white text-[11px] font-bold">{initials}</span>
            </div>
            <span className="text-[13px] font-medium text-slate-700 group-hover:text-brand-navy hidden lg:block transition-colors duration-150">
              {firstName}
            </span>
            <ChevronDown
              size={13}
              className={clsx(
                'text-slate-400 hidden lg:block group-hover:text-brand-navy transition-all duration-150',
                open && 'rotate-180 text-brand-navy'
              )}
            />
          </button>

          {/* Dropdown panel */}
          {open && (
            <div className="absolute right-0 top-[calc(100%+8px)] w-64 bg-white rounded-xl border border-slate-200 shadow-xl z-50 overflow-hidden">

              {/* User info */}
              <div className="px-4 py-3.5 border-b border-slate-100">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-brand-navy flex items-center justify-center shrink-0">
                    <span className="text-white text-[12px] font-bold">{initials}</span>
                  </div>
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-slate-800 truncate leading-tight">
                      {displayName || 'User'}
                    </p>
                    <p className="text-[11px] text-slate-400 truncate mt-0.5 leading-tight">
                      {user?.email ?? ''}
                    </p>
                    <div className="flex items-center gap-1 mt-1">
                      <Shield size={10} className="text-brand-navy/60 shrink-0" />
                      <span className="text-[10px] font-medium text-brand-navy/70 truncate">{primaryRole}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Navigation links */}
              <div className="py-1">
                <Link
                  href="/profile"
                  onClick={() => setOpen(false)}
                  className="flex items-center gap-3 px-4 py-2.5 text-[13px] text-slate-700
                    hover:bg-slate-50 hover:text-brand-navy transition-colors group"
                >
                  <UserCircle size={15} className="text-slate-400 group-hover:text-brand-navy transition-colors shrink-0" />
                  My Profile
                </Link>
              </div>

              {/* Logout */}
              <div className="border-t border-slate-100 py-1">
                <button
                  onClick={handleLogout}
                  disabled={loggingOut}
                  className="w-full flex items-center gap-3 px-4 py-2.5 text-[13px] text-red-600
                    hover:bg-red-50 transition-colors
                    disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {loggingOut ? (
                    <span className="w-[15px] h-[15px] border-2 border-red-200 border-t-red-500 rounded-full animate-spin shrink-0" />
                  ) : (
                    <LogOut size={15} className="shrink-0" />
                  )}
                  {loggingOut ? 'Signing out…' : 'Sign out'}
                </button>
              </div>

            </div>
          )}
        </div>
      </div>

    </header>
  )
}
