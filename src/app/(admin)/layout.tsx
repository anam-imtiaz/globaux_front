'use client'

import Sidebar from '@/components/Sidebar'
import Header from '@/components/Header'
import AuthGuard from '@/components/AuthGuard'
import { SidebarProvider, useSidebar } from '@/context/SidebarContext'
import clsx from 'clsx'

function AdminShell({ children }: { children: React.ReactNode }) {
  const { collapsed } = useSidebar()
  return (
    <div className="flex h-screen bg-slate-50 overflow-hidden">
      <Sidebar />
      <div className={clsx('flex flex-col flex-1 min-w-0 overflow-hidden transition-all', collapsed ? 'ml-16' : 'ml-60')}>
        <Header />
        <main className="flex-1 overflow-y-auto">
          {children}
        </main>
      </div>
    </div>
  )
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthGuard>
      <SidebarProvider>
        <AdminShell>{children}</AdminShell>
      </SidebarProvider>
    </AuthGuard>
  )
}
