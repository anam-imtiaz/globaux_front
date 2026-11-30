'use client'

import { useRouter } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import CompanyForm from '@/components/companies/CompanyForm'
import type { ApiCompany } from '@/components/companies/CompanyTypes'

export default function AddCompanyPage() {
  const router = useRouter()

  function handleSuccess(_saved: ApiCompany) {
    router.push('/companies')
  }

  return (
    <div className="p-6">
      <div>
        {/* Back */}
        <button
          onClick={() => router.push('/companies')}
          className="flex items-center gap-1.5 text-[13px] text-slate-500 hover:text-brand-navy transition-colors mb-5"
        >
          <ArrowLeft size={14} />
          Back to Companies
        </button>

        {/* Header */}
        <div className="mb-6">
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">Add Company</h2>
          <p className="text-[13px] text-slate-500 mt-0.5">Create a new company record</p>
        </div>

        {/* Form card */}
        <div className="bg-white rounded-xl border border-slate-200/60 shadow-sm p-6">
          <CompanyForm
            onSuccess={handleSuccess}
            onCancel={() => router.push('/companies')}
          />
        </div>
      </div>
    </div>
  )
}
