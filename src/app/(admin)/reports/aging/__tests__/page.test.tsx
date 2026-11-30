import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import AgingReportPage from '../page'

const ROW = {
  id: 'BK-001',
  added_on: '05/Jan/26',
  start_date: '01/Feb/26',
  end_date: '10/Feb/26',
  program_term: 'Net 30',
  event_title: 'Spring Gala',
  client: 'Acme Corp',
  property: 'Grand Hyatt Dubai',
  sales_contact: 'John Smith',
  sales_phone: '555-1234',
  sales_email: 'john@example.com',
  percent_fee: 15,
  program_revenue: 5000,
  placement_fee: 750,
  placement_fee_received: 600,
  placement_fee_outstanding: 150,
  team_percentage: 5,
}
const GROUP = { name: 'Jane Doe', data: [ROW] }

function mockFetchDefault(overrides?: (url: string, options?: RequestInit) => Promise<unknown> | undefined) {
  global.fetch = jest.fn((url: string, options?: RequestInit) => {
    const override = overrides?.(url, options)
    if (override) return override
    return Promise.resolve({ ok: true, json: async () => ({ data: { aging_data: [GROUP] } }) })
  }) as unknown as typeof fetch
}

async function waitForLoaded() {
  return screen.findByText('BK-001')
}

describe('AgingReportPage', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    localStorage.clear()
    mockFetchDefault()
  })

  test('auto-fetches on mount with the default 30/90 day range, sending the auth token', async () => {
    localStorage.setItem('gs_token', 'tok-abc')
    render(<AgingReportPage />)

    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    const [url, options] = (global.fetch as jest.Mock).mock.calls[0]
    expect(url).toContain('/api/aging-report?')
    expect(url).toContain('start=30')
    expect(url).toContain('end=90')
    expect(options.headers.Authorization).toBe('Bearer tok-abc')
  })

  test('renders the default filter values in the form', () => {
    render(<AgingReportPage />)
    expect(screen.getByTestId('aging-report-aging_from')).toHaveValue(30)
    expect(screen.getByTestId('aging-report-aging_to')).toHaveValue(90)
  })

  test('renders results grouped by associate from the { data: { aging_data } } shape', async () => {
    render(<AgingReportPage />)

    await waitForLoaded()
    expect(screen.getByTestId('aging-report-results')).toHaveTextContent('BK-001')
    expect(screen.getByTestId('aging-report-results')).toHaveTextContent('Jane Doe')
  })

  test('shows the server error message on a failed fetch', async () => {
    mockFetchDefault(() => Promise.resolve({ ok: false, json: async () => ({ message: 'Failed to load report.' }) }))
    render(<AgingReportPage />)

    expect(await screen.findByTestId('aging-report-error')).toHaveTextContent('Failed to load report.')
  })

  test('shows a generic error when the request throws', async () => {
    mockFetchDefault(() => Promise.reject(new Error('network down')))
    render(<AgingReportPage />)

    expect(await screen.findByTestId('aging-report-error')).toHaveTextContent('Unable to reach the server.')
  })

  test('submitting with edited Aging Of / Days values sends the updated start/end params', async () => {
    render(<AgingReportPage />)
    await waitForLoaded()
    ;(global.fetch as jest.Mock).mockClear()

    await userEvent.clear(screen.getByTestId('aging-report-aging_from'))
    await userEvent.type(screen.getByTestId('aging-report-aging_from'), '15')
    await userEvent.clear(screen.getByTestId('aging-report-aging_to'))
    await userEvent.type(screen.getByTestId('aging-report-aging_to'), '45')
    await userEvent.click(screen.getByTestId('aging-report-submit'))

    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    const [url] = (global.fetch as jest.Mock).mock.calls.at(-1)!
    expect(url).toContain('start=15')
    expect(url).toContain('end=45')
  })

  test('shows "Loading…" and disables the submit button while a request is in flight', async () => {
    let resolveFetch: (v: unknown) => void = () => {}
    mockFetchDefault(() => new Promise((resolve) => { resolveFetch = resolve }))
    render(<AgingReportPage />)

    expect(screen.getByTestId('aging-report-submit')).toBeDisabled()
    expect(screen.getByTestId('aging-report-submit')).toHaveTextContent('Loading…')

    resolveFetch({ ok: true, json: async () => ({ data: { aging_data: [] } }) })
    await waitFor(() => expect(screen.getByTestId('aging-report-submit')).not.toBeDisabled())
    expect(screen.getByTestId('aging-report-submit')).toHaveTextContent('Submit')
  })

  test('Clear resets filters to 30/90 defaults and hides the results', async () => {
    render(<AgingReportPage />)
    await waitForLoaded()

    await userEvent.clear(screen.getByTestId('aging-report-aging_from'))
    await userEvent.type(screen.getByTestId('aging-report-aging_from'), '15')
    await userEvent.click(screen.getByTestId('aging-report-clear'))

    expect(screen.queryByTestId('aging-report-results')).not.toBeInTheDocument()
    expect(screen.getByTestId('aging-report-aging_from')).toHaveValue(30)
    expect(screen.getByTestId('aging-report-aging_to')).toHaveValue(90)
  })

  test('clicking Export downloads an xlsx file named aging-report-<from>-<to>.xlsx', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/download')) {
        return Promise.resolve({ ok: true, json: async () => ({ url: 'https://files.example.com/aging.xlsx' }) })
      }
      return undefined
    })
    render(<AgingReportPage />)
    await waitForLoaded()

    const clickSpy = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    await userEvent.click(screen.getByTestId('aging-report-export'))

    await waitFor(() => expect(clickSpy).toHaveBeenCalledTimes(1))
    const anchor = clickSpy.mock.instances[0] as HTMLAnchorElement
    expect(anchor.href).toBe('https://files.example.com/aging.xlsx')
    expect(anchor.download).toBe('aging-report-30-90.xlsx')
    clickSpy.mockRestore()
  })

  test('shows an error and does not download when the export response omits a file URL', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/download')) {
        return Promise.resolve({ ok: true, json: async () => ({}) })
      }
      return undefined
    })
    render(<AgingReportPage />)
    await waitForLoaded()

    const clickSpy = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    await userEvent.click(screen.getByTestId('aging-report-export'))

    expect(await screen.findByTestId('aging-report-error')).toHaveTextContent('Export failed: no file URL returned.')
    expect(clickSpy).not.toHaveBeenCalled()
    clickSpy.mockRestore()
  })

  test('rejects an unsafe (non-http/https) export URL', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/download')) {
        return Promise.resolve({ ok: true, json: async () => ({ url: 'javascript:alert(1)' }) })
      }
      return undefined
    })
    render(<AgingReportPage />)
    await waitForLoaded()

    const clickSpy = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    await userEvent.click(screen.getByTestId('aging-report-export'))

    expect(await screen.findByTestId('aging-report-error')).toHaveTextContent('Export failed: no file URL returned.')
    expect(clickSpy).not.toHaveBeenCalled()
    clickSpy.mockRestore()
  })

  test('shows the server error message when export fails', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/download')) {
        return Promise.resolve({ ok: false, json: async () => ({ message: 'Export failed.' }) })
      }
      return undefined
    })
    render(<AgingReportPage />)
    await waitForLoaded()

    await userEvent.click(screen.getByTestId('aging-report-export'))
    expect(await screen.findByTestId('aging-report-error')).toHaveTextContent('Export failed.')
  })
})
