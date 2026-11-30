import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import BookingPage from '../page'
import { useAuth } from '@/context/AuthContext'

const push = jest.fn()
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
}))

jest.mock('@/context/AuthContext', () => ({
  useAuth: jest.fn(),
}))

function mockAuthValue(permissions: string[] = ['booking.view', 'booking.create', 'booking.edit', 'booking.delete']) {
  ;(useAuth as jest.Mock).mockReturnValue({
    hasPermission: (perm: string) => permissions.includes(perm),
    isSuperAdmin: false,
  })
}

const BOOKING_A = { id: 1, title: 'Alpha', program_name: 'Alpha Program', company_name: 'CompanyA', property_name: 'Tower', status: 1, start_date: '2026-01-01', end_date: '2026-01-05' }
const BOOKING_B = { id: 2, title: 'Beta', program_name: 'Beta Program', company_name: 'CompanyB', property_name: 'Hall', status: 99, start_date: '2026-02-01', end_date: '2026-02-05' }

const LIST_PAGE_1 = { data: [BOOKING_A, BOOKING_B], total: 2, last_page: 1, stats: { scheduled: 1, consumed: 0, cancelled: 1 } }

function mockFetchDefault(overrides?: (url: string, options?: RequestInit) => Promise<unknown> | undefined) {
  global.fetch = jest.fn((url: string, options?: RequestInit) => {
    const override = overrides?.(url, options)
    if (override) return override
    if (url.includes('/api/events')) {
      return Promise.resolve({ ok: true, json: async () => LIST_PAGE_1 })
    }
    return Promise.resolve({ ok: true, json: async () => ({}) })
  }) as unknown as typeof fetch
}

async function openRowMenuAndClick(bookingId: number, action: string) {
  await userEvent.click(screen.getByTestId(`booking-row-${bookingId}-${action}`))
}

describe('BookingPage', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    localStorage.clear()
    mockAuthValue()
    mockFetchDefault()
  })

  test('loads and renders the booking list with an auth token', async () => {
    localStorage.setItem('gs_token', 'tok-abc')
    render(<BookingPage />)

    expect(await screen.findByTestId('booking-row-1')).toBeInTheDocument()
    expect(screen.getByTestId('booking-row-2')).toBeInTheDocument()
    const [url, options] = (global.fetch as jest.Mock).mock.calls[0]
    expect(url).toContain('/api/events?')
    expect(url).toContain('sort_by=id')
    expect(options.headers.Authorization).toBe('Bearer tok-abc')
  })

  test('renders scheduled/consumed/cancelled stats from the API stats object', async () => {
    render(<BookingPage />)
    await screen.findByTestId('booking-row-1')

    expect(screen.getByTestId('booking-stat-scheduled')).toHaveTextContent('1')
    expect(screen.getByTestId('booking-stat-cancelled')).toHaveTextContent('1')
    expect(screen.getByTestId('booking-stat-all')).toHaveTextContent('2')
  })

  test('shows a fetch error banner with a working Retry button', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/events')) {
        return Promise.resolve({ ok: false, json: async () => ({ message: 'Failed to load bookings.' }) })
      }
      return undefined
    })
    render(<BookingPage />)

    expect(await screen.findByTestId('booking-fetch-error')).toHaveTextContent('Failed to load bookings.')

    mockFetchDefault()
    await userEvent.click(screen.getByTestId('booking-fetch-retry'))

    expect(await screen.findByTestId('booking-row-1')).toBeInTheDocument()
  })

  test('debounces the search input and resets to page 1', async () => {
    render(<BookingPage />)
    await screen.findByTestId('booking-row-1')
    ;(global.fetch as jest.Mock).mockClear()

    await userEvent.type(screen.getByTestId('booking-search'), 'alpha')

    await waitFor(() => expect(global.fetch).toHaveBeenCalled(), { timeout: 2000 })
    const [url] = (global.fetch as jest.Mock).mock.calls.at(-1)!
    expect(url).toContain('search=alpha')
    expect(url).toContain('page=1')
  })

  test('clicking a status filter tab sends the mapped status param', async () => {
    render(<BookingPage />)
    await screen.findByTestId('booking-row-1')
    ;(global.fetch as jest.Mock).mockClear()

    await userEvent.click(screen.getByTestId('booking-filter-cancelled'))

    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    const [url] = (global.fetch as jest.Mock).mock.calls.at(-1)!
    expect(url).toContain('status=99')
  })

  test('clicking a stat card also filters the list by that status', async () => {
    render(<BookingPage />)
    await screen.findByTestId('booking-row-1')
    ;(global.fetch as jest.Mock).mockClear()

    await userEvent.click(screen.getByTestId('booking-stat-scheduled'))

    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    const [url] = (global.fetch as jest.Mock).mock.calls.at(-1)!
    expect(url).toContain('status=1')
  })

  test('sorting by a column sends sort_by/sort_dir and toggles direction on repeat clicks', async () => {
    render(<BookingPage />)
    await screen.findByTestId('booking-row-1')
    ;(global.fetch as jest.Mock).mockClear()

    await userEvent.click(screen.getByTestId('booking-sort-program_name'))
    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    let [url] = (global.fetch as jest.Mock).mock.calls.at(-1)!
    expect(url).toContain('sort_by=program_name')
    expect(url).toContain('sort_dir=asc')

    ;(global.fetch as jest.Mock).mockClear()
    await userEvent.click(screen.getByTestId('booking-sort-program_name'))
    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    ;[url] = (global.fetch as jest.Mock).mock.calls.at(-1)!
    expect(url).toContain('sort_dir=desc')
  })

  test('paginating to another page requests that page', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/events')) {
        return Promise.resolve({ ok: true, json: async () => ({ ...LIST_PAGE_1, total: 15, last_page: 2 }) })
      }
      return undefined
    })
    render(<BookingPage />)
    await screen.findByTestId('booking-row-1')
    ;(global.fetch as jest.Mock).mockClear()

    await userEvent.click(screen.getByTestId('booking-page-2'))

    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    const [url] = (global.fetch as jest.Mock).mock.calls.at(-1)!
    expect(url).toContain('page=2')
  })

  test('hides Add/Edit/Pickup/Account Update/Cancel actions without the corresponding permissions', async () => {
    mockAuthValue(['booking.view'])
    render(<BookingPage />)
    await screen.findByTestId('booking-row-1')

    expect(screen.queryByTestId('booking-add')).not.toBeInTheDocument()
    expect(screen.queryByTestId('booking-row-1-edit')).not.toBeInTheDocument()
    expect(screen.queryByTestId('booking-row-1-pickup')).not.toBeInTheDocument()
    expect(screen.queryByTestId('booking-row-1-account-update')).not.toBeInTheDocument()
    expect(screen.queryByTestId('booking-row-1-cancel')).not.toBeInTheDocument()
  })

  test('shows all actions with full permissions and navigates on click', async () => {
    render(<BookingPage />)
    await screen.findByTestId('booking-row-1')

    await userEvent.click(screen.getByTestId('booking-add'))
    expect(push).toHaveBeenCalledWith('/booking/add')

    await openRowMenuAndClick(1, 'edit')
    expect(push).toHaveBeenCalledWith('/booking/edit?id=1')

    await openRowMenuAndClick(1, 'pickup')
    expect(push).toHaveBeenCalledWith('/booking/pickup?id=1')

    await openRowMenuAndClick(1, 'account-update')
    expect(push).toHaveBeenCalledWith('/booking/account-update?id=1')

    await openRowMenuAndClick(1, 'cancel')
    expect(push).toHaveBeenCalledWith('/booking/cancel?id=1')
  })

  test('exports the current filtered results as CSV', async () => {
    render(<BookingPage />)
    await screen.findByTestId('booking-row-1')
    ;(global.fetch as jest.Mock).mockClear()

    await userEvent.click(screen.getByTestId('booking-export'))

    await waitFor(() => {
      const exportCall = (global.fetch as jest.Mock).mock.calls.find(([u]) => u.includes('per_page=99999'))
      expect(exportCall).toBeDefined()
    })
  })
})
