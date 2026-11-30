import { API_BASE, getToken } from '@/lib/auth'

// Canonical booking status codes, per the filter values the bookings list
// sends to the API (`/booking` page: scheduled=1, consumed=2, cancelled=99).
export const BookingStatus = {
  SCHEDULED: 1,
  CONSUMED: 2,
  CANCELLED: 99,
} as const

export function bookingStatusLabel(status: number | null | undefined): 'Scheduled' | 'Cancelled' | 'Consumed' {
  if (status === BookingStatus.SCHEDULED) return 'Scheduled'
  if (status === BookingStatus.CANCELLED) return 'Cancelled'
  return 'Consumed'
}

export interface BookingItem {
  _key: string
  book_item: string
  quantity: string
  contracted_rate: string
  commissionable_rate: string
}

export interface AssociateItem {
  _key: string
  associate_id: string
  associate_split: string
  gs_leadership: string
}

export interface ApiEventDocument {
  id: number
  filename: string
  path?: string | null
  document_type?: string | null
  url?: string | null
}

export interface ApiBooking {
  id: number
  title: string
  description?: string | null
  event_type?: string | null
  booking_date?: string | null
  start_date?: string | null
  end_date?: string | null
  location?: string | null
  brand_id?: number | null
  sub_brand_id?: number | null
  brand_property_id?: number | null
  property_id?: number | null
  property_name?: string | null
  address_1?: string | null
  address_2?: string | null
  city?: string | null
  state?: string | null
  zip_code?: string | null
  country_id?: number | null
  capacity?: number | null
  status: number
  created_at?: string
  comment?: string | null
  // Booking Details
  currency?: string | null
  currency_id?: number | null
  company?: string | null
  company_id?: number | null
  company_name?: string | null
  program_name?: string | null
  program_term?: string | null
  program_start_date?: string | null
  program_end_date?: string | null
  sales_contact?: string | null
  sales_phone?: string | null
  sales_email?: string | null
  accountant?: string | null
  accountant_contact?: string | null
  accountant_phone?: string | null
  accountant_email?: string | null
  associate_comments?: string | null
  cc_emails?: string | null
  cc_email?: string | null
  mail_adv_invoice?: string | null
  advance_invoice?: string | null
  // Revenue Details
  placement_fee?: string | null
  percent_fee?: string | null
  booking_items?: Omit<BookingItem, '_key'>[] | null
  // Associate Information
  associate_items?: Omit<AssociateItem, '_key'>[] | null
  // Documents
  documents?: ApiEventDocument[] | null
}

// Clones a booking via the backend's /clone endpoint (copies revenue/associate
// details and documents into a new draft event) and navigates to edit it.
export async function cloneBooking(
  booking: { id: number },
  helpers: {
    router: { push: (path: string) => void }
    setCloneLoading: (v: boolean) => void
    setCloneError: (v: string | null) => void
  },
) {
  const { router, setCloneLoading, setCloneError } = helpers
  setCloneLoading(true)
  setCloneError(null)
  try {
    const token = getToken()
    const res = await fetch(`${API_BASE}/api/events/${booking.id}/clone`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      setCloneError(data?.message ?? 'Failed to clone booking.')
      return
    }
    const cloned = data.event ?? data
    router.push(`/booking/edit?id=${cloned.id}`)
  } catch {
    setCloneError('Unable to reach the server.')
  } finally {
    setCloneLoading(false)
  }
}
