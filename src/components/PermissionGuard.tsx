'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { ShieldOff } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'

interface Props {
  permission: string
  children: React.ReactNode
  /** When true (default), redirects to /dashboard instead of showing a 403 UI */
  redirect?: boolean
}

export default function PermissionGuard({ permission, children, redirect = true }: Props) {
  const { hasPermission, isSuperAdmin, isLoading } = useAuth()
  const router = useRouter()
  const allowed = isSuperAdmin || hasPermission(permission)

  useEffect(() => {
    if (!isLoading && !allowed && redirect) {
      router.replace('/dashboard')
    }
  }, [isLoading, allowed, redirect, router])

  if (isLoading) return null

  if (!allowed) {
    if (redirect) return null
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center p-8">
        <div className="w-16 h-16 rounded-2xl bg-slate-100 flex items-center justify-center mb-4">
          <ShieldOff size={28} className="text-slate-400" />
        </div>
        <h2 className="text-[16px] font-semibold text-slate-700 mb-1">Access Denied</h2>
        <p className="text-[13px] text-slate-400 max-w-xs leading-relaxed">
          You don&apos;t have permission to view this page. Contact your administrator to request access.
        </p>
      </div>
    )
  }

  return <>{children}</>
}
