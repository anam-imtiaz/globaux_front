'use client'

import Link from 'next/link'
import Image from 'next/image'
import { usePathname, useRouter } from 'next/navigation'
import { useState, useEffect } from 'react'
import {
  LayoutDashboard, Users, Building2, Settings, LogOut,
  Globe, Globe2, Tag, Hotel, Banknote, CalendarDays, TrendingUp,
  UserCheck, UserPlus, CalendarCheck, ChevronDown, User, List, ShieldCheck,
} from 'lucide-react'
import clsx from 'clsx'
import { useAuth } from '@/context/AuthContext'
import { useSidebar } from '@/context/SidebarContext'
import { API_BASE, getToken, getUserDisplayName, getUserInitials } from '@/lib/auth'

interface ApiModule {
  id: number
  name: string
  slug: string
  main_menu: string
  sort_order: number
  is_active?: boolean
}

// Module slugs (from the backend's module seeder) don't carry a route — this maps
// each one to its actual frontend path.
const MODULE_ROUTES: Record<string, string> = {
  booking: '/booking',
  'view-account': '/accounts',
  'my-account': '/accounts/my',
  'view-meeting': '/meetings',
  users: '/users',
  companies: '/companies',
  country: '/countries',
  brand: '/brands',
  'brand-properties': '/brand-properties',
  currency: '/currencies',
  'expense-types': '/expense-types',
  'revenue-type': '/expense-types',
  'booking-report': '/reports/booking',
  'account-report': '/reports/account',
  'aging-report': '/reports/aging',
  'advance-aging-report': '/reports/advance-aging',
  'client-report': '/reports/client',
  'brand-report': '/reports/brand',
  'city-report': '/reports/city-state',
  'fee-forecasting-report': '/reports/fee-forecasting',
}

const MODULE_ICONS: Record<string, React.ElementType> = {
  booking: CalendarDays,
  'view-account': UserCheck,
  'my-account': UserPlus,
  'view-meeting': CalendarCheck,
  users: Users,
  companies: Building2,
  country: Globe2,
  brand: Tag,
  'brand-properties': Hotel,
  currency: Banknote,
  'expense-types': TrendingUp,
  'revenue-type': TrendingUp,
}

// Icon shown for a main_menu group's own accordion header (multi-item groups only).
const GROUP_ICONS: Record<string, React.ElementType> = {
  sales: User,
  reports: List,
  booking: CalendarDays,
  settings: Settings,
}

interface NavItem {
  href: string
  label: string
  icon: React.ElementType
}

// Static children of the "Settings" accordion (unlike the API-module groups above,
// these don't come from the backend).
const SETTINGS_ITEMS: NavItem[] = [
  { href: '/settings/role', label: 'Role', icon: ShieldCheck },
]

function NavLink({ href, label, icon: Icon, activeHref, collapsed }: {
  href: string
  label: string
  icon: React.ElementType
  activeHref: string | null
  collapsed: boolean
}) {
  const active = href === activeHref
  return (
    <li>
      <Link
        href={href}
        title={collapsed ? label : undefined}
        className={clsx(
          'group flex items-center gap-3 py-2.5 rounded-lg text-[13px] font-medium',
          collapsed ? 'justify-center px-2' : 'px-3',
          'transition-all duration-150 outline-none',
          'focus-visible:ring-2 focus-visible:ring-brand-navy/40 focus-visible:ring-offset-1',
          'active:scale-[0.98]',
          active
            ? 'bg-brand-navy text-white shadow-md shadow-brand-navy/25 hover:bg-brand-navy/90'
            : 'text-slate-500 hover:text-brand-navy hover:bg-brand-navy/[0.07] active:bg-brand-navy/[0.12]'
        )}
      >
        <Icon
          size={16}
          className={clsx(
            'shrink-0 transition-colors duration-150',
            active ? 'text-white' : 'text-slate-400 group-hover:text-brand-navy'
          )}
        />
        {!collapsed && <span className="flex-1 transition-colors duration-150">{label}</span>}
      </Link>
    </li>
  )
}

// A main_menu group with more than one module renders as an accordion: a header
// button (group icon + name + chevron) that expands to show its child links.
// When the whole sidebar is collapsed to the icon rail, it instead renders as a
// single group icon that expands the rail (and opens the group) on click.
function GroupAccordion({ menu, items, activeHref, open, onToggle, sidebarCollapsed, onExpandAndOpen }: {
  menu: string
  items: NavItem[]
  activeHref: string | null
  open: boolean
  onToggle: () => void
  sidebarCollapsed: boolean
  onExpandAndOpen: () => void
}) {
  const Icon = GROUP_ICONS[menu.toLowerCase()] ?? Tag
  const groupActive = items.some(i => i.href === activeHref)

  if (sidebarCollapsed) {
    return (
      <li>
        <button
          onClick={onExpandAndOpen}
          title={menu}
          className={clsx(
            'w-full flex items-center justify-center px-2 py-2.5 rounded-lg',
            'transition-all duration-150 outline-none',
            'focus-visible:ring-2 focus-visible:ring-brand-navy/40',
            'active:scale-[0.98]',
            groupActive
              ? 'text-brand-navy bg-brand-navy/[0.07]'
              : 'text-slate-400 hover:text-brand-navy hover:bg-brand-navy/[0.07]'
          )}
        >
          <Icon size={16} className="shrink-0" />
        </button>
      </li>
    )
  }

  return (
    <li>
      <button
        onClick={onToggle}
        className={clsx(
          'w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13px] font-medium',
          'transition-all duration-150 outline-none',
          'focus-visible:ring-2 focus-visible:ring-brand-navy/40',
          'active:scale-[0.98]',
          groupActive && !open
            ? 'text-brand-navy bg-brand-navy/[0.07]'
            : 'text-slate-500 hover:text-brand-navy hover:bg-brand-navy/[0.07]'
        )}
      >
        <Icon
          size={16}
          className={clsx(
            'shrink-0 transition-colors duration-150',
            groupActive ? 'text-brand-navy' : 'text-slate-400'
          )}
        />
        <span className="flex-1 text-left transition-colors duration-150">{menu}</span>
        {groupActive && !open && (
          <span className="w-1.5 h-1.5 rounded-full bg-brand-navy shrink-0 mr-1" />
        )}
        <ChevronDown
          size={13}
          className={clsx(
            'shrink-0 transition-transform duration-200',
            open ? 'rotate-0' : '-rotate-90',
            groupActive ? 'text-brand-navy' : 'text-slate-400'
          )}
        />
      </button>

      <div
        className={clsx(
          'overflow-hidden transition-all duration-200',
          open ? 'max-h-96 opacity-100 mt-0.5' : 'max-h-0 opacity-0'
        )}
      >
        <ul className="space-y-0.5 pl-3 border-l-2 border-slate-100 ml-4">
          {items.map(item => (
            <NavLink
              key={item.href}
              href={item.href}
              label={item.label}
              icon={item.icon}
              activeHref={activeHref}
              collapsed={false}
            />
          ))}
        </ul>
      </div>
    </li>
  )
}

// Among all rendered nav hrefs, pick the one that best matches the current path:
// an exact match always wins; otherwise the longest prefix match. This prevents a
// short route (e.g. /accounts) from also lighting up while on a more specific
// sibling route (e.g. /accounts/my) that merely shares that prefix.
function bestActiveHref(pathname: string, hrefs: string[]): string | null {
  if (hrefs.includes(pathname)) return pathname
  let best: string | null = null
  for (const href of hrefs) {
    if (pathname.startsWith(href + '/') && (!best || href.length > best.length)) {
      best = href
    }
  }
  return best
}

export default function Sidebar() {
  const pathname = usePathname()
  const router = useRouter()
  const [logoError, setLogoError] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)
  const { user, logout, isSuperAdmin, isAdmin, hasPermission } = useAuth()
  const { collapsed, toggle } = useSidebar()

  const [modules, setModules] = useState<ApiModule[]>([])

  useEffect(() => {
    let cancelled = false
    async function fetchModules() {
      try {
        const token = getToken()
        const res = await fetch(`${API_BASE}/api/modules`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        })
        const data = await res.json().catch(() => ({}))
        if (cancelled) return
        const list: ApiModule[] = Array.isArray(data) ? data : (data.modules ?? data.data ?? [])
        setModules(list)
      } catch {
        if (!cancelled) setModules([])
      }
    }
    fetchModules()
    return () => { cancelled = true }
  }, [])

  const visibleModules = modules
    .filter(m => m.is_active !== false)
    .filter(m => MODULE_ROUTES[m.slug])
    .filter(m => isSuperAdmin || hasPermission(`${m.slug}.view`))
    .sort((a, b) => a.sort_order - b.sort_order)

  // The "Common" main_menu group lives under the Settings accordion in the sidebar
  // instead of standing on its own.
  function normalizeMenuKey(menu: string) {
    return menu.toLowerCase() === 'common' ? 'Settings' : menu
  }

  const groups = visibleModules.reduce<Record<string, ApiModule[]>>((acc, m) => {
    const key = normalizeMenuKey(m.main_menu);
    (acc[key] ??= []).push(m)
    return acc
  }, {})

  const { Settings: settingsModules, ...moduleGroups } = groups
  // Role management has no per-module permission of its own — it's gated the same
  // way the /settings/role page itself is (isAdmin/isSuperAdmin only), so associates
  // and other non-admin roles don't see a link into a page they can't use.
  const canManageRoles = isAdmin || isSuperAdmin
  const settingsItems: NavItem[] = [
    ...(settingsModules ?? []).map(m => ({ href: MODULE_ROUTES[m.slug], label: m.name, icon: MODULE_ICONS[m.slug] ?? Tag })),
    ...(canManageRoles ? SETTINGS_ITEMS : []),
  ]

  const allHrefs = ['/dashboard', ...visibleModules.map(m => MODULE_ROUTES[m.slug]), ...settingsItems.map(i => i.href)]
  const activeHref = bestActiveHref(pathname, allHrefs)

  const activeGroupMenu =
    (() => {
      const menu = visibleModules.find(m => MODULE_ROUTES[m.slug] === activeHref)?.main_menu
      return menu ? normalizeMenuKey(menu) : (settingsItems.some(i => i.href === activeHref) ? 'Settings' : null)
    })()

  const [openGroups, setOpenGroups] = useState<Set<string>>(new Set())
  useEffect(() => {
    if (!activeGroupMenu) return
    setOpenGroups(prev => (prev.has(activeGroupMenu) ? prev : new Set(prev).add(activeGroupMenu)))
  }, [activeGroupMenu])

  function toggleGroup(menu: string) {
    setOpenGroups(prev => {
      const next = new Set(prev)
      next.has(menu) ? next.delete(menu) : next.add(menu)
      return next
    })
  }

  async function handleLogout() {
    setLoggingOut(true)
    try {
      const token = getToken()
      await fetch(`${API_BASE}/api/auth/logout`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
    } catch {
      // proceed with local logout even if the API call fails
    } finally {
      logout()
      router.replace('/login')
    }
  }

  const displayName = getUserDisplayName(user)
  const initials = getUserInitials(user) || 'U'

  return (
    <aside
      className={clsx(
        'fixed inset-y-0 left-0 flex flex-col bg-white border-r border-slate-200 z-50',
        'transition-[width] duration-200',
        collapsed ? 'w-16' : 'w-60'
      )}
    >

      {/* Logo */}
      <div className="px-5 pt-6 pb-5 flex items-center justify-center">
        {collapsed ? (
          <Globe size={22} className="text-brand-navy shrink-0" />
        ) : logoError ? (
          <div className="flex items-center gap-2.5">
            <Globe size={22} className="text-brand-navy" />
            <span className="font-bold text-[15px] tracking-tight text-brand-navy">GlobauxSource</span>
          </div>
        ) : (
          <div className="relative h-14 w-44">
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

      <div className="mx-4 h-px bg-slate-200" />

      {/* Navigation */}
      <nav className={clsx('flex-1 pt-4 pb-2 overflow-y-auto', collapsed ? 'px-2' : 'px-3')}>
        <ul className="space-y-0.5">
          <NavLink href="/dashboard" label="Dashboard" icon={LayoutDashboard} activeHref={activeHref} collapsed={collapsed} />

          {Object.entries(moduleGroups).map(([menu, items]) =>
            items.length === 1 ? (
              <NavLink
                key={menu}
                href={MODULE_ROUTES[items[0].slug]}
                label={menu}
                icon={MODULE_ICONS[items[0].slug] ?? Tag}
                activeHref={activeHref}
                collapsed={collapsed}
              />
            ) : (
              <GroupAccordion
                key={menu}
                menu={menu}
                items={items.map(m => ({ href: MODULE_ROUTES[m.slug], label: m.name, icon: MODULE_ICONS[m.slug] ?? Tag }))}
                activeHref={activeHref}
                open={openGroups.has(menu)}
                onToggle={() => toggleGroup(menu)}
                sidebarCollapsed={collapsed}
                onExpandAndOpen={() => {
                  toggle()
                  setOpenGroups(prev => new Set(prev).add(menu))
                }}
              />
            )
          )}

          {settingsItems.length > 0 && (
            <GroupAccordion
              menu="Settings"
              items={settingsItems}
              activeHref={activeHref}
              open={openGroups.has('Settings')}
              onToggle={() => toggleGroup('Settings')}
              sidebarCollapsed={collapsed}
              onExpandAndOpen={() => {
                toggle()
                setOpenGroups(prev => new Set(prev).add('Settings'))
              }}
            />
          )}
        </ul>
      </nav>

      <div className="mx-4 h-px bg-slate-200" />

      {/* User */}
      <div className="p-3">
        <button
          onClick={handleLogout}
          disabled={loggingOut}
          title={collapsed ? (displayName || 'User') : undefined}
          className={clsx(
            'w-full flex items-center gap-3 py-2.5 rounded-lg cursor-pointer',
            collapsed ? 'justify-center px-2' : 'px-3',
            'transition-all duration-150',
            'hover:bg-brand-navy/[0.07] active:bg-brand-navy/[0.13] active:scale-[0.98]',
            'disabled:opacity-60 disabled:cursor-not-allowed disabled:active:scale-100',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-navy/40',
            'group'
          )}
        >
          <div className="w-7 h-7 rounded-lg bg-brand-navy flex items-center justify-center text-white text-[11px] font-bold shrink-0
            group-hover:brightness-110 transition-all duration-150">
            {initials}
          </div>
          {!collapsed && (
            <>
              <div className="flex-1 min-w-0 text-left">
                <p className="text-[13px] font-medium truncate leading-none text-brand-navy">
                  {displayName || 'User'}
                </p>
                <p className="text-[11px] text-slate-400 truncate mt-1 leading-none">
                  {user?.email ?? ''}
                </p>
              </div>
              {loggingOut ? (
                <span className="w-3.5 h-3.5 border-2 border-slate-300 border-t-brand-navy rounded-full animate-spin shrink-0" />
              ) : (
                <LogOut size={13} className="text-slate-400 group-hover:text-brand-navy transition-colors duration-150 shrink-0" />
              )}
            </>
          )}
        </button>
      </div>

    </aside>
  )
}
