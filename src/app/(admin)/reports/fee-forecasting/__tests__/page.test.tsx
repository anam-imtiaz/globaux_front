import { render, screen, waitFor } from '@testing-library/react'
import FeeForcastingReportPage from '../page'

function makeMonths(fill: number): Record<string, number> {
  const m: Record<string, number> = {}
  for (let i = 1; i <= 12; i++) m[String(i)] = fill
  return m
}

const ASSOCIATE = {
  name: 'Jane Doe',
  associate_total: 10000,
  '2026': {
    actual_recieved: makeMonths(500),
    project_fee_recieved: makeMonths(600),
    actual_recieved_total: 6000,
    project_fee_total: 7200,
  },
}

function mockFetchDefault(overrides?: (url: string, options?: RequestInit) => Promise<unknown> | undefined) {
  global.fetch = jest.fn((url: string, options?: RequestInit) => {
    const override = overrides?.(url, options)
    if (override) return override
    return Promise.resolve({ ok: true, json: async () => ({ data: { forecasting_array: [ASSOCIATE], grand_total: 10000 } }) })
  }) as unknown as typeof fetch
}

async function waitForLoaded() {
  return screen.findByTestId('fee-forecasting-report-associate-0')
}

describe('FeeForcastingReportPage', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    localStorage.clear()
    mockFetchDefault()
  })

  test('auto-fetches on mount with no query params, sending the auth token', async () => {
    localStorage.setItem('gs_token', 'tok-abc')
    render(<FeeForcastingReportPage />)

    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    const [url, options] = (global.fetch as jest.Mock).mock.calls[0]
    expect(url).toContain('/api/fee-forecasting-report')
    expect(url).not.toContain('?')
    expect(options.headers.Authorization).toBe('Bearer tok-abc')
  })

  test('there are no filter, submit, clear, or export controls on this page', async () => {
    render(<FeeForcastingReportPage />)
    await waitForLoaded()

    expect(screen.queryByRole('button', { name: /submit/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /clear/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /export/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  })

  test('renders associates from the { data: { forecasting_array, grand_total } } shape', async () => {
    render(<FeeForcastingReportPage />)

    await waitForLoaded()
    expect(screen.getByTestId('fee-forecasting-report-associate-0')).toHaveTextContent('Jane Doe')
    expect(screen.getByTestId('fee-forecasting-report-grand-total')).toHaveTextContent('$10,000.00')
  })

  test('renders associates from the bare { forecasting_array, grand_total } shape (no "data" wrapper)', async () => {
    mockFetchDefault(() => Promise.resolve({ ok: true, json: async () => ({ forecasting_array: [ASSOCIATE], grand_total: 5000 }) }))
    render(<FeeForcastingReportPage />)

    await waitForLoaded()
    expect(screen.getByTestId('fee-forecasting-report-grand-total')).toHaveTextContent('$5,000.00')
  })

  // The API keys forecasting_array by associate user_id and relies on its
  // own query ordering (last_name ASC) for sort order - but JS objects
  // always enumerate all-numeric keys in ascending numeric order regardless
  // of insertion order, so naively reading Object.values() would render
  // associates sorted by id (63 "Jane Doe" before 64 "Bob Lee") instead of
  // by name. The page must re-sort by name to recover the intended order.
  test('renders associates when forecasting_array is an object keyed by associate id, sorted by name rather than by id', async () => {
    mockFetchDefault(() => Promise.resolve({
      ok: true,
      json: async () => ({
        data: {
          forecasting_array: { '63': ASSOCIATE, '64': { ...ASSOCIATE, name: 'Bob Lee', associate_total: 500 } },
          grand_total: 10500,
        },
      }),
    }))
    render(<FeeForcastingReportPage />)

    await waitForLoaded()
    expect(screen.getByTestId('fee-forecasting-report-associate-0')).toHaveTextContent('Bob Lee')
    expect(screen.getByTestId('fee-forecasting-report-associate-1')).toHaveTextContent('Jane Doe')
    expect(screen.getByTestId('fee-forecasting-report-grand-total')).toHaveTextContent('$10,500.00')
  })

  test('computes the grand total from associate_total sums when the server omits grand_total', async () => {
    mockFetchDefault(() => Promise.resolve({
      ok: true,
      json: async () => ({
        data: {
          forecasting_array: [
            { ...ASSOCIATE, name: 'Jane Doe', associate_total: 1000 },
            { ...ASSOCIATE, name: 'Bob Lee', associate_total: 2500 },
          ],
        },
      }),
    }))
    render(<FeeForcastingReportPage />)

    await waitForLoaded()
    expect(screen.getByTestId('fee-forecasting-report-grand-total')).toHaveTextContent('$3,500.00')
  })

  test('a server-reported grand_total of 0 is discarded in favor of the computed associate_total sum (documented bug: the `> 0` check treats a legitimate zero as absent)', async () => {
    mockFetchDefault(() => Promise.resolve({
      ok: true,
      json: async () => ({
        data: {
          forecasting_array: [{ ...ASSOCIATE, name: 'Jane Doe', associate_total: 4200 }],
          grand_total: 0,
        },
      }),
    }))
    render(<FeeForcastingReportPage />)

    await waitForLoaded()
    // The server explicitly said grand_total is 0, but because of the `> 0` truthiness check,
    // the page recomputes it from associate_total (4200) instead of trusting the server's 0.
    expect(screen.getByTestId('fee-forecasting-report-grand-total')).toHaveTextContent('$4,200.00')
  })

  test('coerces a non-numeric associate_total to 0 when summing for the computed grand total', async () => {
    mockFetchDefault(() => Promise.resolve({
      ok: true,
      json: async () => ({
        data: {
          forecasting_array: [
            { ...ASSOCIATE, name: 'Jane Doe', associate_total: 'not-a-number' },
            { ...ASSOCIATE, name: 'Bob Lee', associate_total: 1000 },
          ],
        },
      }),
    }))
    render(<FeeForcastingReportPage />)

    await waitForLoaded()
    expect(screen.getByTestId('fee-forecasting-report-grand-total')).toHaveTextContent('$1,000.00')
  })

  test('an unrecognized/malformed forecasting_array resolves to an empty list instead of throwing', async () => {
    mockFetchDefault(() => Promise.resolve({ ok: true, json: async () => ({ data: { forecasting_array: 'not-an-array' } }) }))
    render(<FeeForcastingReportPage />)

    await waitFor(() => expect(screen.getByTestId('fee-forecasting-report-count')).toHaveTextContent('0 associates'))
  })

  test('shows the server error message on a failed fetch', async () => {
    mockFetchDefault(() => Promise.resolve({ ok: false, json: async () => ({ message: 'Failed to load report.' }) }))
    render(<FeeForcastingReportPage />)

    expect(await screen.findByTestId('fee-forecasting-report-error')).toHaveTextContent('Failed to load report.')
  })

  test('shows a generic error when the request throws', async () => {
    mockFetchDefault(() => Promise.reject(new Error('network down')))
    render(<FeeForcastingReportPage />)

    expect(await screen.findByTestId('fee-forecasting-report-error')).toHaveTextContent('Unable to reach the server.')
  })

  test('the error banner and the table\'s own empty state render simultaneously on a failed fetch (results are never hidden on error)', async () => {
    mockFetchDefault(() => Promise.resolve({ ok: false, json: async () => ({ message: 'Failed to load report.' }) }))
    render(<FeeForcastingReportPage />)

    expect(await screen.findByTestId('fee-forecasting-report-error')).toBeInTheDocument()
    expect(screen.getByTestId('fee-forecasting-report-results')).toBeInTheDocument()
    expect(screen.getByText('No records found.')).toBeInTheDocument()
  })
})
