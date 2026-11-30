'use client'

import { usePathname } from 'next/navigation'
import PermissionGuard from './PermissionGuard'

/**
 * Maps URL route prefixes to the required `.view` permission.
 * Dashboard and Settings are always accessible — omit them here.
 * Slugs must match what the backend returns in /api/modules (used to build permission IDs).
 */
const ROUTE_PERMISSIONS: Record<string, string> = {
  '/users':            'users.view',
  '/accounts/my':      'my-account.view',
  '/accounts':         'view-account.view',
  '/booking':          'booking.view',
  '/brands':           'brand.view',
  '/brand-properties': 'brand-properties.view',
  '/companies':        'companies.view',
  '/countries':        'country.view',
  '/currencies':       'currency.view',
  '/expense-types':    'expense-types.view',
  '/meetings':         'view-meeting.view',
  '/reports/booking':  'booking-report.view',
  '/reports/account':  'account-report.view',
  '/reports/aging':         'aging-report.view',
  '/reports/advance-aging': 'advance-aging-report.view',
  '/reports/client':        'client-report.view',
  '/reports/brand':         'brand-report.view',
  '/reports/city-state':    'city-report.view',
  '/reports/fee-forecasting': 'fee-forecasting-report.view',
  '/reports':               'reports.view',
}

export default function RoutePermissionGuard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()

  const requiredPerm = Object.entries(ROUTE_PERMISSIONS).find(([route]) =>
    pathname === route || pathname.startsWith(route + '/')
  )?.[1]

  if (!requiredPerm) return <>{children}</>

  return (
    <PermissionGuard permission={requiredPerm} redirect={false}>
      {children}
    </PermissionGuard>
  )
}
