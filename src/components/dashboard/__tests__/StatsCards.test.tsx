import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import StatsCards from '../StatsCards'
import { BookingStatus } from '@/components/booking/BookingTypes'
import type { ApiBooking } from '@/components/booking/BookingTypes'
import type { ApiLead } from '@/components/accounts/AccountTypes'

function booking(overrides: Partial<ApiBooking> = {}): ApiBooking {
  return { id: 1, title: 'Booking', status: BookingStatus.SCHEDULED, created_at: '2026-01-10', ...overrides }
}

function lead(overrides: Partial<ApiLead> = {}): ApiLead {
  return { id: 1, lead_status: { id: 1, title: 'Active' }, created_at: '2026-01-10', ...overrides }
}

beforeAll(() => {
  jest.spyOn(window, 'requestAnimationFrame').mockImplementation((cb: FrameRequestCallback) => {
    cb(1_000_000)
    return 0
  })
})

afterAll(() => {
  ;(window.requestAnimationFrame as jest.Mock).mockRestore()
})

describe('StatsCards', () => {
  test('renders four skeleton cards while loading, with no stat labels', () => {
    render(<StatsCards bookings={[]} leads={[]} loading stats={null} />)
    expect(screen.queryByText('Total Bookings')).not.toBeInTheDocument()
    expect(screen.queryByText('Scheduled')).not.toBeInTheDocument()
  })

  test('derives counts from bookings and leads when no stats are provided', () => {
    const bookings = [
      booking({ id: 1, status: BookingStatus.SCHEDULED }),
      booking({ id: 2, status: BookingStatus.CONSUMED }),
      booking({ id: 3, status: BookingStatus.CANCELLED }),
    ]
    const leads = [
      lead({ id: 1, lead_status: { id: 1, title: 'Active' } }),
      lead({ id: 2, lead_status: { id: 2, title: 'Inactive' } }),
    ]
    render(<StatsCards bookings={bookings} leads={leads} loading={false} stats={null} />)

    expect(screen.getByText('Total Bookings')).toBeInTheDocument()
    expect(screen.getByText('3')).toBeInTheDocument()
    expect(screen.getByText('1 cancelled · 1 scheduled')).toBeInTheDocument()
    expect(screen.getByText('2 total accounts')).toBeInTheDocument()
  })

  test('uses stats.total_accounts for the Active Accounts subtitle when provided', () => {
    render(
      <StatsCards
        bookings={[]}
        leads={[lead({ id: 1 }), lead({ id: 2 })]}
        loading={false}
        stats={{ active_accounts: 82, total_accounts: 219 }}
      />,
    )
    expect(screen.getByText('219 total accounts')).toBeInTheDocument()
  })

  test('prefers stats-provided counts for total/scheduled/consumed/active over local derivation', () => {
    const bookings = [booking({ id: 1, status: BookingStatus.SCHEDULED })]
    const leads = [lead({ id: 1, lead_status: { id: 1, title: 'Active' } })]
    render(
      <StatsCards
        bookings={bookings}
        leads={leads}
        loading={false}
        stats={{ total_bookings: 99, scheduled_bookings: 42, consumed_bookings: 7, active_accounts: 55 }}
      />
    )

    expect(screen.getByText('99')).toBeInTheDocument()
    expect(screen.getByText('42')).toBeInTheDocument()
    expect(screen.getByText('7')).toBeInTheDocument()
    expect(screen.getByText('55')).toBeInTheDocument()
  })

  test('cancelled-count in the "Total Bookings" subtitle always reflects the bookings array, even with stats present', () => {
    const bookings = [
      booking({ id: 1, status: BookingStatus.CANCELLED }),
      booking({ id: 2, status: BookingStatus.CANCELLED }),
    ]
    render(
      <StatsCards
        bookings={bookings}
        leads={[]}
        loading={false}
        stats={{ total_bookings: 500, scheduled_bookings: 10 }}
      />
    )
    expect(screen.getByText('2 cancelled · 10 scheduled')).toBeInTheDocument()
  })

  test('shows "0%" with no up/down arrow distinction when there is no booking activity', () => {
    render(<StatsCards bookings={[]} leads={[]} loading={false} stats={null} />)
    expect(screen.getAllByText('0%').length).toBeGreaterThan(0)
  })

  test('toggles the selected state on a stat card when clicked, and clears it on a second click', async () => {
    render(<StatsCards bookings={[booking()]} leads={[]} loading={false} stats={null} />)
    const card = screen.getByText('Total Bookings').closest('div[class*="rounded-xl"]') as HTMLElement
    expect(card).not.toHaveClass('ring-2')

    await userEvent.click(card)
    expect(card).toHaveClass('ring-2')

    await userEvent.click(card)
    expect(card).not.toHaveClass('ring-2')
  })

  test('renders all four KPI labels', () => {
    render(<StatsCards bookings={[]} leads={[]} loading={false} stats={null} />)
    expect(screen.getByText('Total Bookings')).toBeInTheDocument()
    expect(screen.getByText('Scheduled')).toBeInTheDocument()
    expect(screen.getByText('Consumed')).toBeInTheDocument()
    expect(screen.getByText('Active Accounts')).toBeInTheDocument()
  })
})
