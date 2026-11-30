import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import DashboardPage from '../page'

let mockAuth: { user: Record<string, unknown> | null; isAssociate: boolean } = {
  user: { first_name: 'Ada', name: 'Ada Lovelace' },
  isAssociate: false,
}
jest.mock('@/context/AuthContext', () => ({
  useAuth: () => mockAuth,
}))

jest.mock('@/components/dashboard/StatsCards', () => ({
  __esModule: true,
  default: (props: { loading: boolean }) => (
    <div data-testid="stats-cards-stub">{props.loading ? 'stats-loading' : 'stats-loaded'}</div>
  ),
}))
jest.mock('@/components/dashboard/PlacementsChart', () => ({
  __esModule: true,
  default: () => <div data-testid="placements-chart-stub" />,
}))
jest.mock('@/components/dashboard/DepartmentChart', () => ({
  __esModule: true,
  default: (props: { loading: boolean }) => (
    <div data-testid="department-chart-stub">{props.loading ? 'dept-loading' : 'dept-loaded'}</div>
  ),
}))
jest.mock('@/components/dashboard/RevenueChart', () => ({
  __esModule: true,
  default: () => <div data-testid="revenue-chart-stub" />,
}))
jest.mock('@/components/dashboard/AssociateDashboard', () => ({
  __esModule: true,
  default: () => <div data-testid="associate-dashboard-stub" />,
}))

function mockFetchDefault() {
  global.fetch = jest.fn((url: string) => {
    if (url.includes('/api/events')) {
      return Promise.resolve({ ok: true, json: async () => ({ events: [] }) })
    }
    if (url.includes('/api/leads')) {
      return Promise.resolve({ ok: true, json: async () => ({ data: [] }) })
    }
    if (url.includes('/api/dashboard/stats')) {
      return Promise.resolve({
        ok: true,
        json: async () => ({ total_bookings: 10, scheduled_bookings: 4, consumed_bookings: 5, active_accounts: 3 }),
      })
    }
    return Promise.resolve({ ok: true, json: async () => ({}) })
  }) as unknown as typeof fetch
}

describe('DashboardPage', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    jest.useRealTimers()
    localStorage.clear()
    sessionStorage.clear()
    mockAuth = { user: { first_name: 'Ada', name: 'Ada Lovelace' }, isAssociate: false }
    mockFetchDefault()
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  test('renders AssociateDashboard and skips the admin data fetch when the user is an associate', async () => {
    mockAuth = { user: { first_name: 'Ada' }, isAssociate: true }
    render(<DashboardPage />)

    expect(await screen.findByTestId('associate-dashboard-stub')).toBeInTheDocument()
    expect(screen.queryByTestId('stats-cards-stub')).not.toBeInTheDocument()
    expect(global.fetch).not.toHaveBeenCalled()
  })

  test('renders the admin dashboard with stats and charts when the user is not an associate', async () => {
    render(<DashboardPage />)

    expect(await screen.findByTestId('stats-cards-stub')).toBeInTheDocument()
    expect(screen.getByTestId('placements-chart-stub')).toBeInTheDocument()
    expect(screen.getByTestId('department-chart-stub')).toBeInTheDocument()
    expect(screen.getByTestId('revenue-chart-stub')).toBeInTheDocument()
    expect(screen.queryByTestId('associate-dashboard-stub')).not.toBeInTheDocument()
  })

  test('fetches events, leads, and dashboard stats in parallel with the auth token', async () => {
    localStorage.setItem('gs_token', 'tok-abc')
    render(<DashboardPage />)

    await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(3))
    const calls = (global.fetch as jest.Mock).mock.calls
    const urls = calls.map(([url]) => url)
    expect(urls.some((u: string) => u.includes('/api/events'))).toBe(true)
    expect(urls.some((u: string) => u.includes('/api/leads?per_page=1000'))).toBe(true)
    expect(urls.some((u: string) => u.includes('/api/dashboard/stats'))).toBe(true)
    calls.forEach(([, options]) => {
      expect(options.headers.Authorization).toBe('Bearer tok-abc')
    })
  })

  test('omits the Authorization header when no token is present', async () => {
    render(<DashboardPage />)

    await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(3))
    const calls = (global.fetch as jest.Mock).mock.calls
    calls.forEach(([, options]) => {
      expect(options.headers).toEqual({})
    })
  })

  test('shows a loading state on StatsCards/DepartmentChart until data resolves', async () => {
    let resolveEvents: (v: unknown) => void = () => {}
    global.fetch = jest.fn((url: string) => {
      if (url.includes('/api/events')) {
        return new Promise((resolve) => { resolveEvents = resolve })
      }
      if (url.includes('/api/leads')) return Promise.resolve({ ok: true, json: async () => ({ data: [] }) })
      return Promise.resolve({ ok: true, json: async () => ({}) })
    }) as unknown as typeof fetch

    render(<DashboardPage />)

    expect(screen.getByTestId('stats-cards-stub')).toHaveTextContent('stats-loading')
    expect(screen.getByTestId('department-chart-stub')).toHaveTextContent('dept-loading')

    resolveEvents({ ok: true, json: async () => ({ events: [] }) })
    await waitFor(() => expect(screen.getByTestId('stats-cards-stub')).toHaveTextContent('stats-loaded'))
  })

  test('shows an error banner with a Retry button when the fetch throws', async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error('network down'))
    render(<DashboardPage />)

    expect(await screen.findByText('Unable to reach the server. Please try refreshing.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument()
  })

  test('does not show an error banner on a successful load', async () => {
    render(<DashboardPage />)
    await screen.findByTestId('stats-cards-stub')
    expect(screen.queryByText(/Unable to reach the server/)).not.toBeInTheDocument()
  })

  test('clicking Retry re-invokes the data load', async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error('network down'))
    render(<DashboardPage />)
    await screen.findByRole('button', { name: 'Retry' })
    expect(global.fetch).toHaveBeenCalledTimes(3)

    mockFetchDefault()
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }))

    await waitFor(() => expect(screen.queryByText(/Unable to reach the server/)).not.toBeInTheDocument())
  })

  test('clicking the refresh button reloads dashboard data and disables the button while in flight', async () => {
    render(<DashboardPage />)
    await screen.findByTestId('stats-cards-stub')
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
    resolveEvents({ ok: true, json: async () => ({ events: [] }) })
    await waitFor(() => expect(refreshButton).not.toBeDisabled())
  })

  test('greets the user by first_name, falling back to the first word of name, then "Admin"', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-01-15T09:00:00'))
    mockAuth = { user: { first_name: 'Grace' }, isAssociate: false }
    render(<DashboardPage />)
    expect(await screen.findByText(/Grace/)).toBeInTheDocument()
    jest.useRealTimers()
  })

  test('falls back to the first word of name when first_name is missing', async () => {
    mockAuth = { user: { name: 'Grace Hopper' }, isAssociate: false }
    render(<DashboardPage />)
    expect(await screen.findByText(/Grace/)).toBeInTheDocument()
  })

  test('falls back to "Admin" when no user is present', async () => {
    mockAuth = { user: null, isAssociate: false }
    render(<DashboardPage />)
    expect(await screen.findByText(/Admin/)).toBeInTheDocument()
  })

  test('shows "Good morning" before noon, "Good afternoon" before 5pm, and "Good evening" after', async () => {
    jest.useFakeTimers()

    jest.setSystemTime(new Date('2026-01-15T08:00:00'))
    const { unmount: unmount1 } = render(<DashboardPage />)
    expect(await screen.findByText(/Good morning/)).toBeInTheDocument()
    unmount1()

    jest.setSystemTime(new Date('2026-01-15T14:00:00'))
    const { unmount: unmount2 } = render(<DashboardPage />)
    expect(await screen.findByText(/Good afternoon/)).toBeInTheDocument()
    unmount2()

    jest.setSystemTime(new Date('2026-01-15T20:00:00'))
    render(<DashboardPage />)
    expect(await screen.findByText(/Good evening/)).toBeInTheDocument()
  })
})
