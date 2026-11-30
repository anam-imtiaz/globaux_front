import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import AdvanceAgingReportPage from '../page'

const ROW = {
  first_name: 'Jane',
  last_name: 'Doe',
  event_id: 'EVT-001',
  added_on: '2026-01-05',
  start_date: '2026-02-01',
  end_date: '2026-02-10',
  program_term: 'Net 30',
  event_title: 'Spring Gala',
  client: 'Acme Corp',
  property: 'Grand Hyatt Dubai',
  sales_contact: 'John Smith',
  sales_phone: '555-1234',
  sales_email: 'john@example.com',
  program_revenue: 5000,
  advance_placement_fee: 750,
  placement_fee_due: 150,
}
const GROUP = { name: 'Jane Doe', data: [ROW] }

function mockFetchDefault(overrides?: (url: string, options?: RequestInit) => Promise<unknown> | undefined) {
  global.fetch = jest.fn((url: string, options?: RequestInit) => {
    const override = overrides?.(url, options)
    if (override) return override
    return Promise.resolve({ ok: true, json: async () => ({ data: { advance_aging_data: [GROUP] } }) })
  }) as unknown as typeof fetch
}

async function waitForLoaded() {
  return screen.findByText('EVT-001')
}

describe('AdvanceAgingReportPage', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    localStorage.clear()
    mockFetchDefault()
  })

  test('auto-fetches on mount with the default 30/90 day range, sending the auth token', async () => {
    localStorage.setItem('gs_token', 'tok-abc')
    render(<AdvanceAgingReportPage />)

    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    const [url, options] = (global.fetch as jest.Mock).mock.calls[0]
    expect(url).toContain('/api/advance-aging-report?')
    expect(url).toContain('start=30')
    expect(url).toContain('end=90')
    expect(options.headers.Authorization).toBe('Bearer tok-abc')
  })

  test('renders the default filter values in the form', () => {
    render(<AdvanceAgingReportPage />)
    expect(screen.getByTestId('advance-aging-report-aging_from')).toHaveValue(30)
    expect(screen.getByTestId('advance-aging-report-aging_to')).toHaveValue(90)
  })

  test('renders the { data: { advance_aging_data } } response grouped by associate', async () => {
    mockFetchDefault(() => Promise.resolve({
      ok: true,
      json: async () => ({
        data: {
          advance_aging_data: [
            { name: 'Jane Doe', data: [ROW] },
            { name: 'Bob Lee', data: [{ ...ROW, event_id: 'EVT-002' }] },
          ],
        },
      }),
    }))
    render(<AdvanceAgingReportPage />)

    await waitForLoaded()
    expect(screen.getByTestId('advance-aging-report-results')).toHaveTextContent('Associate: Jane Doe')
    expect(screen.getByTestId('advance-aging-report-results')).toHaveTextContent('Associate: Bob Lee')
    expect(screen.getByTestId('advance-aging-report-results')).toHaveTextContent('EVT-001')
    expect(screen.getByTestId('advance-aging-report-results')).toHaveTextContent('EVT-002')
    expect(screen.getByTestId('advance-aging-report-count')).toHaveTextContent('2 records')
  })

  test('shows the server error message on a failed fetch', async () => {
    mockFetchDefault(() => Promise.resolve({ ok: false, json: async () => ({ message: 'Failed to load report.' }) }))
    render(<AdvanceAgingReportPage />)

    expect(await screen.findByTestId('advance-aging-report-error')).toHaveTextContent('Failed to load report.')
  })

  test('shows a generic error when the request throws', async () => {
    mockFetchDefault(() => Promise.reject(new Error('network down')))
    render(<AdvanceAgingReportPage />)

    expect(await screen.findByTestId('advance-aging-report-error')).toHaveTextContent('Unable to reach the server.')
  })

  test('submitting with edited Aging Of / Days values sends the updated start/end params', async () => {
    render(<AdvanceAgingReportPage />)
    await waitForLoaded()
    ;(global.fetch as jest.Mock).mockClear()

    await userEvent.clear(screen.getByTestId('advance-aging-report-aging_from'))
    await userEvent.type(screen.getByTestId('advance-aging-report-aging_from'), '15')
    await userEvent.clear(screen.getByTestId('advance-aging-report-aging_to'))
    await userEvent.type(screen.getByTestId('advance-aging-report-aging_to'), '45')
    await userEvent.click(screen.getByTestId('advance-aging-report-submit'))

    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    const [url] = (global.fetch as jest.Mock).mock.calls.at(-1)!
    expect(url).toContain('start=15')
    expect(url).toContain('end=45')
  })

  test('shows "Loading…" and disables the submit button while a request is in flight', async () => {
    let resolveFetch: (v: unknown) => void = () => {}
    mockFetchDefault(() => new Promise((resolve) => { resolveFetch = resolve }))
    render(<AdvanceAgingReportPage />)

    expect(screen.getByTestId('advance-aging-report-submit')).toBeDisabled()
    expect(screen.getByTestId('advance-aging-report-submit')).toHaveTextContent('Loading…')

    resolveFetch({ ok: true, json: async () => ({ data: { advance_aging_data: [] } }) })
    await waitFor(() => expect(screen.getByTestId('advance-aging-report-submit')).not.toBeDisabled())
    expect(screen.getByTestId('advance-aging-report-submit')).toHaveTextContent('Submit')
  })

  test('Clear resets filters to 30/90 defaults and hides the results', async () => {
    render(<AdvanceAgingReportPage />)
    await waitForLoaded()

    await userEvent.clear(screen.getByTestId('advance-aging-report-aging_from'))
    await userEvent.type(screen.getByTestId('advance-aging-report-aging_from'), '15')
    await userEvent.click(screen.getByTestId('advance-aging-report-clear'))

    expect(screen.queryByTestId('advance-aging-report-results')).not.toBeInTheDocument()
    expect(screen.getByTestId('advance-aging-report-aging_from')).toHaveValue(30)
    expect(screen.getByTestId('advance-aging-report-aging_to')).toHaveValue(90)
  })

  test('clicking Export downloads an xlsx file named advance-aging-report-<from>-<to>.xlsx', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/download')) {
        return Promise.resolve({ ok: true, json: async () => ({ url: 'https://files.example.com/advance-aging.xlsx' }) })
      }
      return undefined
    })
    render(<AdvanceAgingReportPage />)
    await waitForLoaded()

    const clickSpy = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    await userEvent.click(screen.getByTestId('advance-aging-report-export'))

    await waitFor(() => expect(clickSpy).toHaveBeenCalledTimes(1))
    const anchor = clickSpy.mock.instances[0] as HTMLAnchorElement
    expect(anchor.href).toBe('https://files.example.com/advance-aging.xlsx')
    expect(anchor.download).toBe('advance-aging-report-30-90.xlsx')
    clickSpy.mockRestore()
  })

  test('shows an error and does not download when the export response omits a file URL', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/download')) {
        return Promise.resolve({ ok: true, json: async () => ({}) })
      }
      return undefined
    })
    render(<AdvanceAgingReportPage />)
    await waitForLoaded()

    const clickSpy = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    await userEvent.click(screen.getByTestId('advance-aging-report-export'))

    expect(await screen.findByTestId('advance-aging-report-error')).toHaveTextContent('Export failed: no file URL returned.')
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
    render(<AdvanceAgingReportPage />)
    await waitForLoaded()

    await userEvent.click(screen.getByTestId('advance-aging-report-export'))
    expect(await screen.findByTestId('advance-aging-report-error')).toHaveTextContent('Export failed.')
  })
})
