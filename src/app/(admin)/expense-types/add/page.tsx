'use client'

import { useRouter } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import ExpenseTypeForm from '@/components/expense-types/ExpenseTypeForm'
import type { ApiExpenseType } from '@/components/expense-types/ExpenseTypeTypes'

export default function AddExpenseTypePage() {
  const router = useRouter()

  function handleSuccess(_saved: ApiExpenseType) {
    router.push('/expense-types')
  }

  return (
    <div className="p-6">
      <div>
        <button
          onClick={() => router.push('/expense-types')}
          className="flex items-center gap-1.5 text-[13px] text-slate-500 hover:text-brand-navy transition-colors mb-5"
        >
          <ArrowLeft size={14} />
          Back to Expense Types
        </button>

        <div className="mb-6">
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">Add Expense Type</h2>
          <p className="text-[13px] text-slate-500 mt-0.5">Create a new expense type record</p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/60 shadow-sm p-6">
          <ExpenseTypeForm
            onSuccess={handleSuccess}
            onCancel={() => router.push('/expense-types')}
          />
        </div>
      </div>
    </div>
  )
}
