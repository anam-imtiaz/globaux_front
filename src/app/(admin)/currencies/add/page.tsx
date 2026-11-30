'use client'

import { useRouter } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import CurrencyForm from '@/components/currencies/CurrencyForm'
import type { ApiCurrency } from '@/components/currencies/CurrencyTypes'

export default function AddCurrencyPage() {
  const router = useRouter()

  function handleSuccess(_saved: ApiCurrency) {
    router.push('/currencies')
  }

  return (
    <div className="p-6">
      <div>
        {/* Back */}
        <button
          onClick={() => router.push('/currencies')}
          className="flex items-center gap-1.5 text-[13px] text-slate-500 hover:text-brand-navy transition-colors mb-5"
        >
          <ArrowLeft size={14} />
          Back to Currency Management
        </button>

        {/* Header */}
        <div className="mb-6">
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">Add Currency</h2>
          <p className="text-[13px] text-slate-500 mt-0.5">Create a new currency</p>
        </div>

        {/* Form card */}
        <div className="bg-white rounded-xl border border-slate-200/60 shadow-sm p-6">
          <CurrencyForm
            onSuccess={handleSuccess}
            onCancel={() => router.push('/currencies')}
          />
        </div>
      </div>
    </div>
  )
}
