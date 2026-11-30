'use client'

import clsx from 'clsx'
import { useSidebar } from '@/context/SidebarContext'

export default function AdminContent({ children }: { children: React.ReactNode }) {
  const { collapsed } = useSidebar()

  return (
    <div
      className={clsx(
        'flex flex-col flex-1 min-w-0 overflow-hidden transition-[margin] duration-200',
        collapsed ? 'ml-16' : 'ml-60'
      )}
    >
      {children}
    </div>
  )
}
