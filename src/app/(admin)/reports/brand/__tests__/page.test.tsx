import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import BrandReportPage from '../page'
import { defaultReportDateRange } from '@/lib/date'

const ITEM = {
  id: 'BK-001', added_on: '2026-01-05', property: 'Grand Hyatt Dubai', client: 'Acme Corp',
  start_date: '2026-02-01', end_date: '2026-02-10', original_quantity: 10, current_quantity: 8,
  original_revenue: 5000, current_revenue: 4000, percent_fee: 15, program_fee: 750,
  fee_received: 600, fee_received_date: '2026-02-15', team_percentage: 5, balance_due: 150, ar_status: 'paid',
}
const BRAND = {
  name: 'Hyatt', total_original_revenue: 5000, total_current_revenue: 4000,
  grand_original_revenue: 5000, grand_current_revenue: 4000, data: [ITEM],
}

function mockFetchDefault(overrides?: (url: string, options?: RequestInit) => Promise<unknown> | undefined) {
  global.fetch = jest.fn((url: string, options?: RequestInit) => {
    const override = overrides?.(url, options)
    if (override) return override
    return Promise.resolve({ ok: true, json: async () => ({ data: { brand_data: [BRAND] } }) })
  }) as unknown as typeof fetch
}

async function waitForLoaded() {
  return screen.findByText('BK-001')
}

function mockBlobResponse(overrides: Partial<{ ok: boolean; headers: Record<string, string> }> = {}) {
  return {
    ok: overrides.ok ?? true,
    headers: { get: (key: string) => (overrides.headers ?? {})[key.toLowerCase()] ?? null },
    blob: async () => new Blob(['xlsx-bytes']),
    json: async () => ({}),
  }
}

describe('BrandReportPage', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    localStorage.clear()
    mockFetchDefault()
    if (!('createObjectURL' in URL)) (URL as any).createObjectURL = () => ''
    if (!('revokeObjectURL' in URL)) (URL as any).revokeObjectURL = () => {}
    jest.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-url')
    jest.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
  })

  test('auto-fetches on mount with the default Booking Date criteria and date range, sending the auth token', async () => {
    localStorage.setItem('gs_token', 'tok-abc')
    render(<BrandReportPage />)

    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    const [url, options] = (global.fetch as jest.Mock).mock.calls[0]
    expect(url).toContain('/api/brand-report?')
    expect(url).toContain('criteria=created_at')
    const { date_from, date_to } = defaultReportDateRange()
    expect(url).toContain(`date_from=${date_from}`)
    expect(url).toContain(`date_to=${date_to}`)
    expect(options.headers.Authorization).toBe('Bearer tok-abc')
  })

  test('renders brand-grouped results from the { data: { brand_data } } shape', async () => {
    render(<BrandReportPage />)

    await waitForLoaded()
    expect(screen.getByTestId('brand-report-results')).toHaveTextContent('BK-001')
    expect(screen.getByTestId('brand-report-results')).toHaveTextContent('Hyatt')
  })

  test('an unrecognized response shape resolves to an empty list instead of throwing', async () => {
    mockFetchDefault(() => Promise.resolve({ ok: true, json: async () => ([ITEM]) }))
    render(<BrandReportPage />)

    await waitFor(() => expect(screen.getByTestId('brand-report-count')).toHaveTextContent('0 brands · 0 bookings'))
  })

  test('renders brand-grouped results when brand_data and sub_brand_data are keyed objects, as the real API returns', async () => {
    mockFetchDefault(() => Promise.resolve({
      ok: true,
      json: async () => ({
        data: {
          brand_data: {
            '6128': {
              name: 'GlobauxSource',
              total_original_revenue: 2850873,
              total_current_revenue: 2900108,
              grand_original_revenue: 3300873,
              grand_current_revenue: 3350108,
              data: [ITEM],
              sub_brand_data: {
                '6161': {
                  sub_brand_name: 'Housing and Registration',
                  total_original_revenue: 450000,
                  total_current_revenue: 450000,
                  data: [{ ...ITEM, id: 'BK-SUB' }],
                },
              },
            },
          },
        },
      }),
    }))
    render(<BrandReportPage />)

    await waitForLoaded()
    expect(screen.getByTestId('brand-report-results')).toHaveTextContent('GlobauxSource')
    expect(screen.getByTestId('brand-report-results')).toHaveTextContent('Housing and Registration')
    expect(screen.getByTestId('brand-report-results')).toHaveTextContent('BK-SUB')
    expect(screen.getByTestId('brand-report-count')).toHaveTextContent('1 brand · 2 bookings')
  })

  test('shows the server error message on a failed fetch', async () => {
    mockFetchDefault(() => Promise.resolve({ ok: false, json: async () => ({ message: 'Failed to load report.' }) }))
    render(<BrandReportPage />)

    expect(await screen.findByTestId('brand-report-error')).toHaveTextContent('Failed to load report.')
  })

  test('shows a generic error when the request throws', async () => {
    mockFetchDefault(() => Promise.reject(new Error('network down')))
    render(<BrandReportPage />)

    expect(await screen.findByTestId('brand-report-error')).toHaveTextContent('Unable to reach the server.')
  })

  test('switching to Program Start Date criteria hides no fields but sends criteria=start_date and clears the date range', async () => {
    render(<BrandReportPage />)
    await waitForLoaded()

    await userEvent.click(screen.getByTestId('brand-report-criteria-program_start'))
    ;(global.fetch as jest.Mock).mockClear()
    await userEvent.click(screen.getByTestId('brand-report-submit'))

    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    const [url] = (global.fetch as jest.Mock).mock.calls.at(-1)!
    expect(url).toContain('criteria=start_date')
    expect(url).not.toContain('date_from=')
    expect(url).not.toContain('date_to=')
  })

  test('picking "Today" on the From date picker sets the value and closes the popover', async () => {
    render(<BrandReportPage />)
    await waitForLoaded()

    await userEvent.click(screen.getByTestId('brand-report-date_from'))
    await userEvent.click(screen.getByTestId('brand-report-date_from-today'))

    expect(screen.queryByTestId('brand-report-date_from-today')).not.toBeInTheDocument()
    const today = new Date()
    const expected = today.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    expect(screen.getByTestId('brand-report-date_from')).toHaveTextContent(expected)
  })

  test('shows "Loading…" and disables the submit button while a request is in flight', async () => {
    let resolveFetch: (v: unknown) => void = () => {}
    mockFetchDefault(() => new Promise((resolve) => { resolveFetch = resolve }))
    render(<BrandReportPage />)

    expect(screen.getByTestId('brand-report-submit')).toBeDisabled()
    expect(screen.getByTestId('brand-report-submit')).toHaveTextContent('Loading…')

    resolveFetch({ ok: true, json: async () => ({ data: { brand_data: [] } }) })
    await waitFor(() => expect(screen.getByTestId('brand-report-submit')).not.toBeDisabled())
    expect(screen.getByTestId('brand-report-submit')).toHaveTextContent('Submit')
  })

  test('Clear resets filters to defaults and hides the results', async () => {
    render(<BrandReportPage />)
    await waitForLoaded()

    await userEvent.click(screen.getByTestId('brand-report-criteria-program_start'))
    await userEvent.click(screen.getByTestId('brand-report-clear'))

    expect(screen.queryByTestId('brand-report-results')).not.toBeInTheDocument()
    expect(screen.getByTestId('brand-report-criteria-booking_date')).toBeChecked()
  })

  test('Export is not gated on having results — clicking it with zero rows still attempts a download', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/download')) return Promise.resolve(mockBlobResponse())
      return Promise.resolve({ ok: true, json: async () => ({ data: { brand_data: [] } }) })
    })
    render(<BrandReportPage />)
    await waitFor(() => expect(screen.getByTestId('brand-report-count')).toHaveTextContent('0 brands · 0 bookings'))

    expect(screen.getByTestId('brand-report-export')).not.toBeDisabled()

    const clickSpy = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    await userEvent.click(screen.getByTestId('brand-report-export'))

    await waitFor(() => expect(clickSpy).toHaveBeenCalledTimes(1))
    clickSpy.mockRestore()
  })

  test('Export uses the filename from the Content-Disposition header when present', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/download')) {
        return Promise.resolve(mockBlobResponse({ headers: { 'content-disposition': 'attachment; filename="custom-brand-export.xlsx"' } }))
      }
      return undefined
    })
    render(<BrandReportPage />)
    await waitForLoaded()

    const clickSpy = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    await userEvent.click(screen.getByTestId('brand-report-export'))

    await waitFor(() => expect(clickSpy).toHaveBeenCalledTimes(1))
    const anchor = clickSpy.mock.instances[0] as HTMLAnchorElement
    expect(anchor.download).toBe('custom-brand-export.xlsx')
    expect(anchor.href).toBe('blob:mock-url')
    clickSpy.mockRestore()
  })

  test('Export falls back to brand-report-<from>-<to>.xlsx when no Content-Disposition header is present', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/download')) return Promise.resolve(mockBlobResponse())
      return undefined
    })
    render(<BrandReportPage />)
    await waitForLoaded()

    const clickSpy = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    await userEvent.click(screen.getByTestId('brand-report-export'))

    await waitFor(() => expect(clickSpy).toHaveBeenCalledTimes(1))
    const anchor = clickSpy.mock.instances[0] as HTMLAnchorElement
    const { date_from, date_to } = defaultReportDateRange()
    expect(anchor.download).toBe(`brand-report-${date_from}-${date_to}.xlsx`)
    clickSpy.mockRestore()
  })

  test('shows the server error message when export fails', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/download')) {
        return Promise.resolve({ ok: false, json: async () => ({ message: 'Export failed.' }) })
      }
      return undefined
    })
    render(<BrandReportPage />)
    await waitForLoaded()

    await userEvent.click(screen.getByTestId('brand-report-export'))
    expect(await screen.findByTestId('brand-report-error')).toHaveTextContent('Export failed.')
  })

  test('shows a generic export error when the export response has no JSON body', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/download')) {
        return Promise.resolve({ ok: false, json: () => Promise.reject(new Error('bad json')) })
      }
      return undefined
    })
    render(<BrandReportPage />)
    await waitForLoaded()

    await userEvent.click(screen.getByTestId('brand-report-export'))
    expect(await screen.findByTestId('brand-report-error')).toHaveTextContent('Export failed.')
  })

  test('shows a generic error when the export request throws', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/download')) return Promise.reject(new Error('network down'))
      return undefined
    })
    render(<BrandReportPage />)
    await waitForLoaded()

    await userEvent.click(screen.getByTestId('brand-report-export'))
    expect(await screen.findByTestId('brand-report-error')).toHaveTextContent('Export failed. Unable to reach the server.')
  })
})
