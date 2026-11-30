'use client'

import { useRouter } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import CountryForm from '@/components/countries/CountryForm'
import type { ApiCountry } from '@/components/countries/CountryTypes'

export default function AddCountryPage() {
  const router = useRouter()

  function handleSuccess(_saved: ApiCountry) {
    router.push('/countries')
  }

  return (
    <div className="p-6">
      <div>
        {/* Back */}
        <button
          onClick={() => router.push('/countries')}
          className="flex items-center gap-1.5 text-[13px] text-slate-500 hover:text-brand-navy transition-colors mb-5"
        >
          <ArrowLeft size={14} />
          Back to Countries
        </button>

        {/* Header */}
        <div className="mb-6">
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">Add Country</h2>
          <p className="text-[13px] text-slate-500 mt-0.5">Create a new country record</p>
        </div>

        {/* Form card */}
        <div className="bg-white rounded-xl border border-slate-200/60 shadow-sm p-6">
          <CountryForm
            onSuccess={handleSuccess}
            onCancel={() => router.push('/countries')}
          />
        </div>
      </div>
    </div>
  )
}
