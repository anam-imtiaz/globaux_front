'use client'

import { useRouter } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import BookingForm from '@/components/booking/BookingForm'
import type { ApiBooking } from '@/components/booking/BookingTypes'

export default function AddBookingPage() {
  const router = useRouter()

  function handleSuccess(_saved: ApiBooking) {
    router.push('/booking')
  }

  return (
    <div className="p-6">
      <div>
        <button
          onClick={() => router.push('/booking')}
          className="flex items-center gap-1.5 text-[13px] text-slate-500 hover:text-brand-navy transition-colors mb-5"
        >
          <ArrowLeft size={14} />
          Back to Booking
        </button>

        <div className="mb-6">
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">Add Booking</h2>
          <p className="text-[13px] text-slate-500 mt-0.5">Create a new booking record</p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/60 shadow-sm p-6">
          <BookingForm
            onSuccess={handleSuccess}
            onCancel={() => router.push('/booking')}
          />
        </div>
      </div>
    </div>
  )
}
