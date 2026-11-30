'use client'

import { useRouter } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import BrandForm from '@/components/brands/BrandForm'
import type { ApiBrand } from '@/components/brands/BrandTypes'

export default function AddBrandPage() {
  const router = useRouter()

  function handleSuccess(_saved: ApiBrand) {
    router.push('/brands')
  }

  return (
    <div className="p-6">
      <div>
        <button
          onClick={() => router.push('/brands')}
          className="flex items-center gap-1.5 text-[13px] text-slate-500 hover:text-brand-navy transition-colors mb-5"
        >
          <ArrowLeft size={14} />
          Back to Brands
        </button>

        <div className="mb-6">
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">Add Brand</h2>
          <p className="text-[13px] text-slate-500 mt-0.5">Create a new brand record</p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/60 shadow-sm p-6">
          <BrandForm
            onSuccess={handleSuccess}
            onCancel={() => router.push('/brands')}
          />
        </div>
      </div>
    </div>
  )
}
