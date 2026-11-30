import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import RevenueChart from '../RevenueChart'

function mockFetchWith(rows: Array<{ label: string; amount?: number }>) {
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ data: rows }),
  }) as unknown as typeof fetch
}

describe('RevenueChart', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    localStorage.clear()
    mockFetchWith([{ label: 'Jan', amount: 1500 }, { label: 'Feb', amount: 2000 }])
  })

  test('fetches the revenue overview for the default 1Y period on mount', async () => {
    render(<RevenueChart />)
    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    const [url] = (global.fetch as jest.Mock).mock.calls[0]
    expect(url).toContain('/api/dashboard/revenue-overview?period=1Y')
    expect(await screen.findByText('Revenue Overview')).toBeInTheDocument()
  })

  test('displays the formatted total revenue in $K notation', async () => {
    render(<RevenueChart />)
    expect(await screen.findByText('$3.50K')).toBeInTheDocument()
  })

  test('displays the formatted total revenue in $M notation for large totals', async () => {
    mockFetchWith([{ label: 'Jan', amount: 16_030_194.99 }])
    render(<RevenueChart />)
    expect(await screen.findByText('$16.03M')).toBeInTheDocument()
  })

  test('switching periods re-fetches with the new period and updates the subtitle', async () => {
    render(<RevenueChart />)
    await screen.findByText('Revenue Overview')

    await userEvent.click(screen.getByRole('button', { name: '90D' }))

    await waitFor(() => {
      const urls = (global.fetch as jest.Mock).mock.calls.map(([u]: [string]) => u)
      expect(urls.some((u: string) => u.includes('period=90D'))).toBe(true)
    })
    expect(screen.getByText('Last quarter · Monthly')).toBeInTheDocument()
  })

  test('shows "No revenue data available" and hides the total when every bucket is zero', async () => {
    mockFetchWith([{ label: 'Jan', amount: 0 }])
    render(<RevenueChart />)
    expect(await screen.findByText('No revenue data available')).toBeInTheDocument()
    expect(screen.queryByText(/^\$/)).not.toBeInTheDocument()
  })

  test('shows "No revenue data available" when the API returns no rows', async () => {
    mockFetchWith([])
    render(<RevenueChart />)
    expect(await screen.findByText('No revenue data available')).toBeInTheDocument()
  })
})
