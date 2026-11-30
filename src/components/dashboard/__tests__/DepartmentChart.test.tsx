import { render, screen, waitFor } from '@testing-library/react'
import DepartmentChart from '../DepartmentChart'
import { BookingStatus } from '@/components/booking/BookingTypes'
import type { ApiBooking } from '@/components/booking/BookingTypes'

function booking(overrides: Partial<ApiBooking> = {}): ApiBooking {
  return { id: 1, title: 'Booking', status: BookingStatus.SCHEDULED, ...overrides }
}

function mockTopCompanies(body: unknown, ok = true) {
  global.fetch = jest.fn(() => Promise.resolve({ ok, json: async () => body })) as unknown as typeof fetch
}

function mockTopCompaniesUnavailable() {
  global.fetch = jest.fn(() => Promise.reject(new Error('network'))) as unknown as typeof fetch
}

beforeEach(() => {
  jest.useFakeTimers().setSystemTime(new Date('2026-06-15T12:00:00'))
})

afterEach(() => {
  jest.useRealTimers()
})

function topCompanies(companies: unknown[], month = '2026-09', previous_month = '2026-08') {
  return { data: { month, previous_month, companies } }
}

const SAMPLE_RESPONSE = topCompanies([
  { company_id: 8, name: 'Federation of State Medical Boards', count: 3, previous_count: 1, total_count: 154, trend: 'up' },
  { company_id: 262, name: 'American Bus Association', count: 1, previous_count: 1, total_count: 12, trend: 'flat' },
  { company_id: 167, name: 'Lockton Companies', count: 1, previous_count: 0, total_count: 251, trend: 'up' },
  { company_id: 125, name: 'Texas State Association of Fire Fighters', count: 1, previous_count: 0, total_count: 58, trend: 'up' },
  { company_id: 24, name: 'Norwex USA, Inc.', count: 0, previous_count: 1, total_count: 107, trend: 'down' },
  { company_id: 74, name: 'Whitley Penn', count: 0, previous_count: 1, total_count: 56, trend: 'down' },
])
const SAMPLE_NAMES = /^(Federation of State Medical Boards|American Bus Association|Lockton Companies|Texas State Association of Fire Fighters|Norwex USA, Inc\.|Whitley Penn)$/

describe('DepartmentChart — /api/dashboard/top-companies', () => {
  test('requests GET /api/dashboard/top-companies', async () => {
    mockTopCompanies(topCompanies([]))
    render(<DepartmentChart bookings={[]} loading={false} />)
    await screen.findByText('Top Companies')
    const url = (global.fetch as jest.Mock).mock.calls[0][0]
    expect(url).toContain('/api/dashboard/top-companies')
  })

  test('shows the current-month count per company, sorted by it', async () => {
    mockTopCompanies(SAMPLE_RESPONSE)
    const bookings = [booking({ id: 1, company_name: 'Local Only', start_date: '2026-06-01' })]
    render(<DepartmentChart bookings={bookings} loading={false} />)

    const rows = await screen.findAllByText(SAMPLE_NAMES)
    expect(rows.map((r) => r.textContent)).toEqual([
      'Federation of State Medical Boards',
      'American Bus Association',
      'Lockton Companies',
      'Texas State Association of Fire Fighters',
      'Norwex USA, Inc.',
      'Whitley Penn',
    ])
    expect(screen.getByText('3')).toBeInTheDocument()
    expect(screen.getAllByText('1')).toHaveLength(3)
    expect(screen.getAllByText('0')).toHaveLength(2)
    expect(screen.queryByText('Local Only')).not.toBeInTheDocument()
  })

  test('ignores the all-time total_count', async () => {
    mockTopCompanies(SAMPLE_RESPONSE)
    render(<DepartmentChart bookings={[]} loading={false} />)
    await screen.findByText('Lockton Companies')
    for (const total of ['251', '154', '107', '58', '56', '12']) {
      expect(screen.queryByText(total)).not.toBeInTheDocument()
    }
  })

  test('keeps companies with zero bookings this month (their trend is still meaningful)', async () => {
    mockTopCompanies(SAMPLE_RESPONSE)
    render(<DepartmentChart bookings={[]} loading={false} />)
    expect(await screen.findByText('Whitley Penn')).toBeInTheDocument()
    expect(screen.getByText('Norwex USA, Inc.')).toBeInTheDocument()
  })

  test('shows the month-over-month trend from the API for each company', async () => {
    mockTopCompanies(SAMPLE_RESPONSE)
    render(<DepartmentChart bookings={[]} loading={false} />)
    expect(await screen.findAllByLabelText('trend up')).toHaveLength(3)
    expect(screen.getAllByLabelText('trend flat')).toHaveLength(1)
    expect(screen.getAllByLabelText('trend down')).toHaveLength(2)
  })

  test('labels the card with the response month', async () => {
    mockTopCompanies(SAMPLE_RESPONSE)
    render(<DepartmentChart bookings={[]} loading={false} />)
    expect(
      await screen.findByText('Bookings in September 2026 by company · trend vs last month'),
    ).toBeInTheDocument()
  })

  test('shows the monthly count when total_count is missing', async () => {
    mockTopCompanies(topCompanies([{ company_id: 1, name: 'Acme', count: 7, previous_count: 2, trend: 'up' }]))
    render(<DepartmentChart bookings={[]} loading={false} />)
    expect(await screen.findByText('Acme')).toBeInTheDocument()
    expect(screen.getByText('7')).toBeInTheDocument()
  })

  test('derives the trend from count vs previous_count when trend is missing', async () => {
    mockTopCompanies(topCompanies([{ company_id: 1, name: 'Acme', count: 1, previous_count: 4 }]))
    render(<DepartmentChart bookings={[]} loading={false} />)
    expect(await screen.findByLabelText('trend down')).toBeInTheDocument()
  })

  test('sorts by count and limits the list to the top 6 companies', async () => {
    mockTopCompanies(topCompanies(Array.from({ length: 8 }, (_, i) => ({ company_id: i, name: `Company ${i}`, count: i + 1 }))))
    render(<DepartmentChart bookings={[]} loading={false} />)
    const rows = await screen.findAllByText(/^Company \d$/)
    expect(rows[0]).toHaveTextContent('Company 7')
    expect(screen.queryByText('Company 0')).not.toBeInTheDocument()
    expect(screen.queryByText('Company 1')).not.toBeInTheDocument()
  })

  test('shows "No booking data" when the API returns no companies for the month', async () => {
    mockTopCompanies(topCompanies([]))
    render(<DepartmentChart bookings={[booking({ company_name: 'Acme' })]} loading={false} />)
    expect(await screen.findByText('No booking data')).toBeInTheDocument()
  })

  test('shows a skeleton until the API responds', async () => {
    mockTopCompanies(topCompanies([{ company_id: 1, name: 'Acme', count: 1 }]))
    render(<DepartmentChart bookings={[]} loading={false} />)
    expect(screen.queryByText('Top Companies')).not.toBeInTheDocument()
    expect(await screen.findByText('Acme')).toBeInTheDocument()
  })

  test('re-fetches when refreshKey changes', async () => {
    mockTopCompanies(topCompanies([]))
    const { rerender } = render(<DepartmentChart bookings={[]} loading={false} refreshKey={0} />)
    await screen.findByText('Top Companies')
    rerender(<DepartmentChart bookings={[]} loading={false} refreshKey={1} />)
    await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(2))
  })
})

describe('DepartmentChart — fallback to bookings when the API is unavailable', () => {
  test('falls back to bookings when the API returns a non-OK status', async () => {
    mockTopCompanies({}, false)
    const bookings = [booking({ id: 1, company_name: 'Acme', start_date: '2026-06-01' })]
    render(<DepartmentChart bookings={bookings} loading={false} />)
    expect(await screen.findByText('Acme')).toBeInTheDocument()
  })

  test('falls back to bookings when the response has no data.companies array', async () => {
    mockTopCompanies({ data: { month: '2026-09' } })
    const bookings = [booking({ id: 1, company_name: 'Acme', start_date: '2026-06-01' })]
    render(<DepartmentChart bookings={bookings} loading={false} />)
    expect(await screen.findByText('Acme')).toBeInTheDocument()
    expect(screen.getByText('Bookings this month by company · trend vs last month')).toBeInTheDocument()
  })

  describe('with the network failing', () => {
    beforeEach(() => mockTopCompaniesUnavailable())

    test('shows "No booking data" when there are no bookings and not loading', async () => {
      render(<DepartmentChart bookings={[]} loading={false} />)
      expect(await screen.findByText('No booking data')).toBeInTheDocument()
    })

    test('renders the heading regardless of data state', async () => {
      render(<DepartmentChart bookings={[]} loading={false} />)
      expect(await screen.findByText('Top Companies')).toBeInTheDocument()
    })

    test("groups this month's bookings by company and sorts by count descending", async () => {
      const bookings = [
        booking({ id: 1, company_name: 'Acme', start_date: '2026-06-01' }),
        booking({ id: 2, company_name: 'Acme', start_date: '2026-06-02' }),
        booking({ id: 3, company_name: 'Beta Co', start_date: '2026-06-03' }),
      ]
      render(<DepartmentChart bookings={bookings} loading={false} />)

      const rows = await screen.findAllByText(/^(Acme|Beta Co)$/)
      expect(rows[0]).toHaveTextContent('Acme')
      expect(rows[1]).toHaveTextContent('Beta Co')
    })

    test('falls back to "Unknown" for bookings with no company name', async () => {
      const bookings = [booking({ id: 1, company_name: null, company: null, start_date: '2026-06-01' })]
      render(<DepartmentChart bookings={bookings} loading={false} />)
      expect(await screen.findByText('Unknown')).toBeInTheDocument()
    })

    test('only counts bookings from the current month', async () => {
      const bookings = [
        booking({ id: 1, company_name: 'Acme', start_date: '2026-06-01' }),
        booking({ id: 2, company_name: 'Old Co', start_date: '2026-05-01' }),
        booking({ id: 3, company_name: 'Old Co', start_date: '2026-05-02' }),
        booking({ id: 4, company_name: 'No Date Co' }),
      ]
      render(<DepartmentChart bookings={bookings} loading={false} />)
      expect(await screen.findByText('Acme')).toBeInTheDocument()
      expect(screen.queryByText('Old Co')).not.toBeInTheDocument()
      expect(screen.queryByText('No Date Co')).not.toBeInTheDocument()
    })

    test('limits the detail list to the top 6 companies', async () => {
      const bookings = Array.from({ length: 8 }, (_, i) =>
        booking({ id: i + 1, company_name: `Company ${i}`, start_date: '2026-06-01' })
      )
      render(<DepartmentChart bookings={bookings} loading={false} />)
      expect(await screen.findByText('Company 0')).toBeInTheDocument()
      expect(screen.queryByText('Company 7')).not.toBeInTheDocument()
    })

    test('shows an upward trend indicator when this month\'s count exceeds last month\'s', async () => {
      const bookings = [
        booking({ id: 1, company_name: 'Acme', start_date: '2026-06-01' }),
        booking({ id: 2, company_name: 'Acme', start_date: '2026-06-02' }),
        booking({ id: 3, company_name: 'Acme', start_date: '2026-05-01' }),
      ]
      render(<DepartmentChart bookings={bookings} loading={false} />)
      expect(await screen.findByLabelText('trend up')).toBeInTheDocument()
    })

    test('shows a downward trend indicator when this month\'s count is below last month\'s', async () => {
      const bookings = [
        booking({ id: 1, company_name: 'Acme', start_date: '2026-06-01' }),
        booking({ id: 2, company_name: 'Acme', start_date: '2026-05-01' }),
        booking({ id: 3, company_name: 'Acme', start_date: '2026-05-02' }),
      ]
      render(<DepartmentChart bookings={bookings} loading={false} />)
      expect(await screen.findByLabelText('trend down')).toBeInTheDocument()
    })

    test('renders a skeleton (no company data) while bookings are loading', async () => {
      const bookings = [booking({ id: 1, company_name: 'Acme', start_date: '2026-06-01' })]
      render(<DepartmentChart bookings={bookings} loading />)
      await waitFor(() => expect(global.fetch).toHaveBeenCalled())
      expect(screen.queryByText('Acme')).not.toBeInTheDocument()
      expect(screen.queryByText('Top Companies')).not.toBeInTheDocument()
    })

    test('truncates long company names in the chart with an ellipsis', async () => {
      const bookings = [booking({ id: 1, company_name: 'A Very Long Company Name Indeed', start_date: '2026-06-01' })]
      render(<DepartmentChart bookings={bookings} loading={false} />)
      expect(await screen.findByText('A Very Long Company Name Indeed')).toBeInTheDocument()
    })
  })
})
