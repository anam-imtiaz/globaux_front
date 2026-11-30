'use client'

import { useRouter } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import BrandPropertyForm from '@/components/brand-properties/BrandPropertyForm'
import type { ApiBrandProperty } from '@/components/brand-properties/BrandPropertyTypes'

export default function AddBrandPropertyPage() {
  const router = useRouter()

  function handleSuccess(_saved: ApiBrandProperty) {
    router.push('/brand-properties')
  }

  return (
    <div className="p-6">
      <div>
        <button
          onClick={() => router.push('/brand-properties')}
          className="flex items-center gap-1.5 text-[13px] text-slate-500 hover:text-brand-navy transition-colors mb-5"
        >
          <ArrowLeft size={14} />
          Back to Brand Properties
        </button>

        <div className="mb-6">
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">Add Brand Property</h2>
          <p className="text-[13px] text-slate-500 mt-0.5">Create a new brand property record</p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/60 shadow-sm p-6">
          <BrandPropertyForm
            onSuccess={handleSuccess}
            onCancel={() => router.push('/brand-properties')}
          />
        </div>
      </div>
    </div>
  )
}
