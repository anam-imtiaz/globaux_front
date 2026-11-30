import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import AssociateDashboard from '../AssociateDashboard'
import { BookingStatus } from '@/components/booking/BookingTypes'

let mockAuth: { user: Record<string, unknown> | null } = { user: { first_name: 'Sam' } }
jest.mock('@/context/AuthContext', () => ({
  useAuth: () => mockAuth,
}))

beforeAll(() => {
  jest.spyOn(window, 'requestAnimationFrame').mockImplementation((cb: FrameRequestCallback) => {
    cb(1_000_000)
    return 0
  })
})

afterAll(() => {
  ;(window.requestAnimationFrame as jest.Mock).mockRestore()
})

function mockFetchWith(events: unknown, leads: unknown, stats: unknown = {}) {
  global.fetch = jest.fn((url: string) => {
    if (url.includes('/api/events')) return Promise.resolve({ ok: true, json: async () => events })
    if (url.includes('/api/leads')) return Promise.resolve({ ok: true, json: async () => leads })
    if (url.includes('/api/dashboard/stats')) return Promise.resolve({ ok: true, json: async () => stats })
    return Promise.resolve({ ok: true, json: async () => ({}) })
  }) as unknown as typeof fetch
}

describe('AssociateDashboard', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    localStorage.clear()
    sessionStorage.clear()
    mockAuth = { user: { first_name: 'Sam' } }
    mockFetchWith({ events: [] }, { data: [] })
  })

  test('greets the user by first_name, falling back to "there" when absent', async () => {
    render(<AssociateDashboard />)
    expect(await screen.findByText(/Sam/)).toBeInTheDocument()
  })

  test('falls back to "there" when no user name is available', async () => {
    mockAuth = { user: null }
    render(<AssociateDashboard />)
    expect(await screen.findByText(/there/)).toBeInTheDocument()
  })

  test('shows an empty-state message when there are no upcoming bookings', async () => {
    render(<AssociateDashboard />)
    expect(await screen.findByText('No upcoming bookings')).toBeInTheDocument()
  })

  test('shows an empty-state message when there are no accounts assigned', async () => {
    render(<AssociateDashboard />)
    expect(await screen.findByText('No accounts assigned')).toBeInTheDocument()
  })

  test('lists scheduled bookings under Upcoming Bookings, sorted by soonest date', async () => {
    mockFetchWith(
      {
        events: [
          { id: 1, title: 'Later Event', status: BookingStatus.SCHEDULED, start_date: '2026-03-01', location: 'NYC' },
          { id: 2, title: 'Sooner Event', status: BookingStatus.SCHEDULED, start_date: '2026-01-20' },
          { id: 3, title: 'Cancelled Event', status: BookingStatus.CANCELLED, start_date: '2026-01-10' },
        ],
      },
      { data: [] }
    )
    render(<AssociateDashboard />)

    const sooner = await screen.findByText('Sooner Event')
    const later = screen.getByText('Later Event')
    expect(screen.queryByText('Cancelled Event')).not.toBeInTheDocument()
    expect(screen.getByText('2 scheduled')).toBeInTheDocument()

    const positions = sooner.compareDocumentPosition(later)
    expect(positions & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  test('lists leads under My Accounts, falling back to account_name then "Unnamed Account"', async () => {
    mockFetchWith(
      { events: [] },
      {
        data: [
          { id: 1, company_title: 'Acme Corp', lead_status: { title: 'Active' } },
          { id: 2, account_name: 'Fallback Name', lead_status: { title: 'New' } },
          { id: 3, lead_status: { title: 'Cold' } },
        ],
      }
    )
    render(<AssociateDashboard />)

    expect(await screen.findByText('Acme Corp')).toBeInTheDocument()
    expect(screen.getByText('Fallback Name')).toBeInTheDocument()
    expect(screen.getByText('Unnamed Account')).toBeInTheDocument()
    expect(screen.getByText('3 total')).toBeInTheDocument()
  })

  test('prefers the events meta.total for "My Bookings" over the local array length', async () => {
    mockFetchWith(
      { events: [{ id: 1, title: 'A', status: BookingStatus.SCHEDULED }], meta: { total: 250 } },
      { data: [] }
    )
    render(<AssociateDashboard />)
    expect(await screen.findByText('250')).toBeInTheDocument()
  })

  test('silently keeps the empty state and shows no error message when the fetch fails', async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error('network down'))
    render(<AssociateDashboard />)

    await waitFor(() => expect(screen.getByText('No upcoming bookings')).toBeInTheDocument())
    expect(screen.queryByText(/error/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/unable to reach/i)).not.toBeInTheDocument()
  })

  test('clicking refresh reloads data and disables the button while in flight', async () => {
    render(<AssociateDashboard />)
    await screen.findByText('No upcoming bookings')
    expect(global.fetch).toHaveBeenCalledTimes(3)

    let resolveEvents: (v: unknown) => void = () => {}
    global.fetch = jest.fn((url: string) => {
      if (url.includes('/api/events')) return new Promise((resolve) => { resolveEvents = resolve })
      if (url.includes('/api/leads')) return Promise.resolve({ ok: true, json: async () => ({ data: [] }) })
      return Promise.resolve({ ok: true, json: async () => ({}) })
    }) as unknown as typeof fetch

    const refreshButton = screen.getByRole('button')
    await userEvent.click(refreshButton)
    expect(refreshButton).toBeDisabled()

    resolveEvents({ events: [] })
    await waitFor(() => expect(refreshButton).not.toBeDisabled())
  })
})
