'use client'

import Link from 'next/link'
import { ChevronRight, ShieldCheck } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'

export default function SettingsPage() {
  const { isAdmin, isSuperAdmin } = useAuth()
  const canManageRoles = isAdmin || isSuperAdmin

  return (
    <div className="p-6 space-y-5">
      <div>
        <h2 className="text-xl font-bold text-slate-900 tracking-tight">Settings</h2>
        <p className="text-[13px] text-slate-500 mt-0.5">Manage application settings</p>
      </div>

      {canManageRoles && (
        <Link
          href="/settings/role"
          data-testid="settings-role-link"
          className="flex items-center gap-3 rounded-xl border border-slate-200/60 bg-white shadow-sm px-5 py-4 hover:border-blue-300 hover:bg-blue-50/40 transition-all"
        >
          <div className="w-9 h-9 rounded-lg bg-blue-50 flex items-center justify-center shrink-0">
            <ShieldCheck size={16} className="text-blue-600" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-[13px] font-semibold text-slate-800">Roles &amp; Permissions</p>
            <p className="text-[12px] text-slate-500">Manage access levels and what each role can do</p>
          </div>
          <ChevronRight size={16} className="text-slate-400 shrink-0" />
        </Link>
      )}
    </div>
  )
}
