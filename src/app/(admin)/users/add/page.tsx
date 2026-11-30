'use client'

import { useRouter } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import UserForm from '@/components/users/UserForm'
import type { ApiUser } from '@/components/users/UserModal'

export default function AddUserPage() {
  const router = useRouter()

  function handleSuccess(_saved: ApiUser) {
    router.push('/users')
  }

  return (
    <div className="p-6">
      <div>
        {/* Back */}
        <button
          onClick={() => router.push('/users')}
          className="flex items-center gap-1.5 text-[13px] text-slate-500 hover:text-brand-navy transition-colors mb-5"
        >
          <ArrowLeft size={14} />
          Back to User Management
        </button>

        {/* Header */}
        <div className="mb-6">
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">Add User</h2>
          <p className="text-[13px] text-slate-500 mt-0.5">Create a new user account</p>
        </div>

        {/* Form card */}
        <div className="bg-white rounded-xl border border-slate-200/60 shadow-sm p-6">
          <UserForm
            onSuccess={handleSuccess}
            onCancel={() => router.push('/users')}
          />
        </div>
      </div>
    </div>
  )
}
