import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import PlacementsChart from '../PlacementsChart'

function mockFetchWith(rows: Array<{ label: string; scheduled?: number; consumed?: number; cancelled?: number }>) {
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ data: rows }),
  }) as unknown as typeof fetch
}

describe('PlacementsChart', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    localStorage.clear()
    mockFetchWith([{ label: 'Jan', scheduled: 3, consumed: 2, cancelled: 1 }])
  })

  test('fetches the bookings overview for the default 1Y period on mount', async () => {
    render(<PlacementsChart />)
    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    const [url] = (global.fetch as jest.Mock).mock.calls[0]
    expect(url).toContain('/api/dashboard/bookings-overview?period=1Y')
    expect(await screen.findByText('Bookings Overview')).toBeInTheDocument()
    expect(screen.getByText('Full year · Monthly')).toBeInTheDocument()
  })

  test('switching to a different period re-fetches with the new period and updates the subtitle', async () => {
    render(<PlacementsChart />)
    await screen.findByText('Bookings Overview')

    await userEvent.click(screen.getByRole('button', { name: '7D' }))

    await waitFor(() => {
      const urls = (global.fetch as jest.Mock).mock.calls.map(([u]: [string]) => u)
      expect(urls.some((u: string) => u.includes('period=7D'))).toBe(true)
    })
    expect(screen.getByText('Last 7 days · Daily')).toBeInTheDocument()
  })

  test('shows "No booking data available" when every period bucket totals zero', async () => {
    mockFetchWith([{ label: 'Jan', scheduled: 0, consumed: 0, cancelled: 0 }])
    render(<PlacementsChart />)
    expect(await screen.findByText('No booking data available')).toBeInTheDocument()
  })

  test('shows "No booking data available" when the API returns no rows at all', async () => {
    mockFetchWith([])
    render(<PlacementsChart />)
    expect(await screen.findByText('No booking data available')).toBeInTheDocument()
  })

  test('renders the chart (no empty-state message) when at least one bucket has activity', async () => {
    render(<PlacementsChart />)
    await screen.findByText('Bookings Overview')
    expect(screen.queryByText('No booking data available')).not.toBeInTheDocument()
  })

  test('keeps previously loaded data visible if a later period fetch fails', async () => {
    render(<PlacementsChart />)
    await screen.findByText('Bookings Overview')
    expect(screen.queryByText('No booking data available')).not.toBeInTheDocument()

    global.fetch = jest.fn().mockRejectedValue(new Error('network down'))
    await userEvent.click(screen.getByRole('button', { name: '30D' }))

    await waitFor(() => expect(screen.getByText('Last 30 days · Weekly')).toBeInTheDocument())
    expect(screen.queryByText('No booking data available')).not.toBeInTheDocument()
  })
})
