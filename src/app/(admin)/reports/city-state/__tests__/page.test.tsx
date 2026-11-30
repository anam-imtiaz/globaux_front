import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import CityStateReportPage from '../page'
import { defaultReportDateRange } from '@/lib/date'

const ITEM = {
  id: 'BK-001', added_on: '2026-01-05', property: 'Grand Hyatt Dubai', client: 'Acme Corp',
  start_date: '2026-02-01', end_date: '2026-02-10', original_quantity: 10, current_quantity: 8,
  original_revenue: 5000, current_revenue: 4000, percent_fee: 15, program_fee: 750,
  fee_received: 600, fee_received_date: '2026-02-15', team_percentage: 5, balance_due: 150, ar_status: 'paid',
}
const GROUP = {
  name: 'Dubai', total_original_revenue: 5000, total_current_revenue: 4000,
  grand_original_revenue: 5000, grand_current_revenue: 4000, data: [ITEM],
}

function mockFetchDefault(overrides?: (url: string, options?: RequestInit) => Promise<unknown> | undefined) {
  global.fetch = jest.fn((url: string, options?: RequestInit) => {
    const override = overrides?.(url, options)
    if (override) return override
    if (url.includes('/api/brand-properties/cities')) {
      return Promise.resolve({ ok: true, json: async () => ({ cities: [{ id: 1, city: 'Dubai' }, { id: 2, city: 'Riyadh' }] }) })
    }
    if (url.includes('/api/states')) {
      return Promise.resolve({ ok: true, json: async () => ({ states: [{ id: 1, state: 'Texas', code: 'TX' }] }) })
    }
    if (url.includes('/download')) {
      return Promise.resolve({ ok: true, json: async () => ({ url: 'https://files.example.com/exports/city-report-abc.xlsx' }) })
    }
    return Promise.resolve({ ok: true, json: async () => ({ data: { city_data: [GROUP] } }) })
  }) as unknown as typeof fetch
}

async function waitForLoaded() {
  return screen.findByText('BK-001')
}

describe('CityStateReportPage', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    localStorage.clear()
    mockFetchDefault()
  })

  test('auto-fetches on mount with the default Booking Date criteria, city report type, and date range, sending the auth token', async () => {
    localStorage.setItem('gs_token', 'tok-abc')
    render(<CityStateReportPage />)

    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    const reportCall = (global.fetch as jest.Mock).mock.calls.find(([u]) => u.includes('/api/city-report?'))!
    const [url, options] = reportCall
    expect(url).toContain('criteria=created_at')
    expect(url).toContain('report_type=city')
    const { date_from, date_to } = defaultReportDateRange()
    expect(url).toContain(`date_from=${date_from}`)
    expect(url).toContain(`date_to=${date_to}`)
    expect(options.headers.Authorization).toBe('Bearer tok-abc')
  })

  test('fetches city/state metadata on mount and populates the City dropdown', async () => {
    render(<CityStateReportPage />)
    await waitForLoaded()

    const citySelect = screen.getByTestId('city-state-report-city') as HTMLSelectElement
    const options = within(citySelect).getAllByRole('option').map(o => o.textContent)
    expect(options).toEqual(['All Cities', 'Dubai', 'Riyadh'])
  })

  test('renders grouped results from the { data: { city_data } } shape (Shape 1)', async () => {
    render(<CityStateReportPage />)

    await waitForLoaded()
    expect(screen.getByTestId('city-state-report-results')).toHaveTextContent('BK-001')
    expect(screen.getByTestId('city-state-report-results')).toHaveTextContent('Dubai')
  })

  test('handles the { city_data: [...] } shape (Shape 2)', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/city-report?')) return Promise.resolve({ ok: true, json: async () => ({ city_data: [GROUP] }) })
      return undefined
    })
    render(<CityStateReportPage />)

    await waitForLoaded()
    expect(screen.getByTestId('city-state-report-results')).toHaveTextContent('Dubai')
  })

  test('handles a { data: [...] } array of city groups (Shape 3)', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/city-report?')) return Promise.resolve({ ok: true, json: async () => ({ data: [GROUP] }) })
      return undefined
    })
    render(<CityStateReportPage />)

    await waitForLoaded()
    expect(screen.getByTestId('city-state-report-results')).toHaveTextContent('Dubai')
  })

  test('handles a top-level array of city groups (Shape 4)', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/city-report?')) return Promise.resolve({ ok: true, json: async () => ([GROUP]) })
      return undefined
    })
    render(<CityStateReportPage />)

    await waitForLoaded()
    expect(screen.getByTestId('city-state-report-results')).toHaveTextContent('Dubai')
  })

  test('falls back to flat rows via the { rows: [...] } shape when no group shape matches', async () => {
    const flatRow = { booking_id: 'BK-200', booking_date: '2026-01-05', property: 'Ritz', client: 'Beta', original_revenue: 1000, placement_fee_pct: 10, total_fee: 100, total_fee_received: 50, ar_status: 'paid' }
    mockFetchDefault((url) => {
      if (url.includes('/api/city-report?')) return Promise.resolve({ ok: true, json: async () => ({ rows: [flatRow] }) })
      return undefined
    })
    render(<CityStateReportPage />)

    await screen.findByText('BK-200')
    expect(screen.getByTestId('city-state-report-count')).toHaveTextContent('1 record')
  })

  test('shows the server error message on a failed fetch', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/city-report?')) return Promise.resolve({ ok: false, json: async () => ({ message: 'Failed to load report.' }) })
      return undefined
    })
    render(<CityStateReportPage />)

    expect(await screen.findByTestId('city-state-report-error')).toHaveTextContent('Failed to load report.')
  })

  test('shows a generic error when the report request throws', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/city-report?')) return Promise.reject(new Error('network down'))
      return undefined
    })
    render(<CityStateReportPage />)

    expect(await screen.findByTestId('city-state-report-error')).toHaveTextContent('Unable to reach the server.')
  })

  test('a failed metadata fetch does not surface an error or block the main report', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/brand-properties/cities') || url.includes('/api/states')) return Promise.reject(new Error('meta down'))
      return undefined
    })
    const errSpy = jest.spyOn(console, 'error').mockImplementation(() => {})
    render(<CityStateReportPage />)

    await waitForLoaded()
    expect(screen.queryByTestId('city-state-report-error')).not.toBeInTheDocument()
    errSpy.mockRestore()
  })

  test('switching to Program Start Date criteria clears the date range and sends criteria=start_date', async () => {
    render(<CityStateReportPage />)
    await waitForLoaded()
    ;(global.fetch as jest.Mock).mockClear()

    await userEvent.click(screen.getByTestId('city-state-report-criteria-program_start'))
    await userEvent.click(screen.getByTestId('city-state-report-submit'))

    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    const reportCall = (global.fetch as jest.Mock).mock.calls.find(([u]) => u.includes('/api/city-report?'))!
    const [url] = reportCall
    expect(url).toContain('criteria=start_date')
    expect(url).not.toContain('date_from=')
    expect(url).not.toContain('date_to=')
  })

  test('switching Report Type to State swaps the City select for a State select and clears both values', async () => {
    render(<CityStateReportPage />)
    await waitForLoaded()

    expect(screen.getByTestId('city-state-report-city')).toBeInTheDocument()
    expect(screen.queryByTestId('city-state-report-state')).not.toBeInTheDocument()

    await userEvent.click(screen.getByTestId('city-state-report-report_type-state'))

    expect(screen.queryByTestId('city-state-report-city')).not.toBeInTheDocument()
    const stateSelect = screen.getByTestId('city-state-report-state') as HTMLSelectElement
    expect(stateSelect).toHaveValue('')
    const options = within(stateSelect).getAllByRole('option').map(o => o.textContent)
    expect(options).toEqual(['All States', 'Texas'])
  })

  test('submitting with report_type=state and a selected state sends the state code param', async () => {
    render(<CityStateReportPage />)
    await waitForLoaded()

    await userEvent.click(screen.getByTestId('city-state-report-report_type-state'))
    await userEvent.selectOptions(screen.getByTestId('city-state-report-state'), 'TX')
    ;(global.fetch as jest.Mock).mockClear()
    await userEvent.click(screen.getByTestId('city-state-report-submit'))

    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    const reportCall = (global.fetch as jest.Mock).mock.calls.find(([u]) => u.includes('/api/city-report?'))!
    const [url] = reportCall
    expect(url).toContain('report_type=state')
    expect(url).toContain('state=TX')
    expect(url).not.toContain('city=')
  })

  test('selecting a city sends the city name as the city param', async () => {
    render(<CityStateReportPage />)
    await waitForLoaded()

    await userEvent.selectOptions(screen.getByTestId('city-state-report-city'), 'Dubai')
    ;(global.fetch as jest.Mock).mockClear()
    await userEvent.click(screen.getByTestId('city-state-report-submit'))

    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    const reportCall = (global.fetch as jest.Mock).mock.calls.find(([u]) => u.includes('/api/city-report?'))!
    const [url] = reportCall
    expect(url).toContain('city=Dubai')
  })

  test('shows "Loading…" and disables the submit button while a request is in flight', async () => {
    let resolveFetch: (v: unknown) => void = () => {}
    mockFetchDefault((url) => {
      if (url.includes('/api/city-report?')) return new Promise((resolve) => { resolveFetch = resolve })
      return undefined
    })
    render(<CityStateReportPage />)

    expect(screen.getByTestId('city-state-report-submit')).toBeDisabled()
    expect(screen.getByTestId('city-state-report-submit')).toHaveTextContent('Loading…')

    resolveFetch({ ok: true, json: async () => ({ data: { city_data: [] } }) })
    await waitFor(() => expect(screen.getByTestId('city-state-report-submit')).not.toBeDisabled())
    expect(screen.getByTestId('city-state-report-submit')).toHaveTextContent('Submit')
  })

  test('Clear resets filters to defaults and hides the results', async () => {
    render(<CityStateReportPage />)
    await waitForLoaded()

    await userEvent.click(screen.getByTestId('city-state-report-report_type-state'))
    await userEvent.click(screen.getByTestId('city-state-report-clear'))

    expect(screen.queryByTestId('city-state-report-results')).not.toBeInTheDocument()
    expect(screen.getByTestId('city-state-report-criteria-booking_date')).toBeChecked()
    expect(screen.getByTestId('city-state-report-report_type-city')).toBeChecked()
  })

  test('Export downloads using the filename derived from the last path segment of the returned URL', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/download')) return Promise.resolve({ ok: true, json: async () => ({ url: 'https://files.example.com/exports/custom-name.xlsx' }) })
      if (url.includes('/api/city-report?')) return Promise.resolve({ ok: true, json: async () => ({ data: { city_data: [GROUP] } }) })
      return undefined
    })
    render(<CityStateReportPage />)
    await waitForLoaded()

    const clickSpy = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    await userEvent.click(screen.getByTestId('city-state-report-export'))

    await waitFor(() => expect(clickSpy).toHaveBeenCalledTimes(1))
    const anchor = clickSpy.mock.instances[0] as HTMLAnchorElement
    expect(anchor.href).toBe('https://files.example.com/exports/custom-name.xlsx')
    expect(anchor.download).toBe('custom-name.xlsx')
    clickSpy.mockRestore()
  })

  test('a trailing-slash URL leaves the download filename empty rather than using the <from>-<to>.xlsx fallback', async () => {
    // `fileUrl.split('/').pop() ?? fallback` only falls back on null/undefined, but split().pop()
    // never returns those for a non-empty string — a trailing slash yields '' (falsy but not
    // nullish), so the `??` never fires. Pinning this real (likely unintended) behavior rather
    // than the ideal one.
    mockFetchDefault((url) => {
      if (url.includes('/download')) return Promise.resolve({ ok: true, json: async () => ({ url: 'https://files.example.com/' }) })
      return undefined
    })
    render(<CityStateReportPage />)
    await waitForLoaded()

    const clickSpy = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    await userEvent.click(screen.getByTestId('city-state-report-export'))

    await waitFor(() => expect(clickSpy).toHaveBeenCalledTimes(1))
    const anchor = clickSpy.mock.instances[0] as HTMLAnchorElement
    expect(anchor.href).toBe('https://files.example.com/')
    expect(anchor.download).toBe('')
    clickSpy.mockRestore()
  })

  test('shows an error and does not download when the export response omits a file URL', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/download')) return Promise.resolve({ ok: true, json: async () => ({}) })
      return undefined
    })
    render(<CityStateReportPage />)
    await waitForLoaded()

    const clickSpy = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    await userEvent.click(screen.getByTestId('city-state-report-export'))

    expect(await screen.findByTestId('city-state-report-error')).toHaveTextContent('Export failed: no file URL returned.')
    expect(clickSpy).not.toHaveBeenCalled()
    clickSpy.mockRestore()
  })

  test('shows the server error message when export fails', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/download')) return Promise.resolve({ ok: false, json: async () => ({ message: 'Export failed.' }) })
      return undefined
    })
    render(<CityStateReportPage />)
    await waitForLoaded()

    await userEvent.click(screen.getByTestId('city-state-report-export'))
    expect(await screen.findByTestId('city-state-report-error')).toHaveTextContent('Export failed.')
  })

  test('shows a generic error when the export request throws', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/download')) return Promise.reject(new Error('network down'))
      return undefined
    })
    render(<CityStateReportPage />)
    await waitForLoaded()

    await userEvent.click(screen.getByTestId('city-state-report-export'))
    expect(await screen.findByTestId('city-state-report-error')).toHaveTextContent('Export failed. Unable to reach the server.')
  })
})
