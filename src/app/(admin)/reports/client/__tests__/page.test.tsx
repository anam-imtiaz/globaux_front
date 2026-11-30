import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import ClientReportPage from '../page'
import { defaultReportDateRange } from '@/lib/date'

function mockFetchDefault(overrides?: (url: string, options?: RequestInit) => Promise<unknown> | undefined) {
  global.fetch = jest.fn((url: string, options?: RequestInit) => {
    const override = overrides?.(url, options)
    if (override) return override
    return Promise.resolve({
      ok: true,
      json: async () => ({
        data: {
          client_data: [{
            name: 'Acme Corp',
            total_original_revenue: '5000',
            total_current_revenue: '4000',
            data: [{
              id: 'BK-001',
              added_on: '05/Jan/26',
              property: 'Grand Hyatt Dubai',
              client: 'Acme Corp',
              start_date: '01/Feb/26',
              end_date: '10/Feb/26',
              original_quantity: '10',
              original_revenue: '5,000',
              percent_fee: '15',
              program_fee: '750',
              current_quantity: '8',
              current_revenue: '4,000',
              fee_received: '600',
              fee_received_date: '2026-02-15',
              raw_associate_fee: 200,
              raw_associate_fee_received: 150,
              leadership_fee: '100',
              team_percentage: '5',
              raw_balance_due: 150,
              ar_status: 'paid',
            }],
          }],
        },
      }),
    })
  }) as unknown as typeof fetch
}

async function waitForLoaded() {
  return screen.findByText('#BK-001')
}

function mockBlobResponse(overrides: Partial<{ ok: boolean; headers: Record<string, string> }> = {}) {
  return {
    ok: overrides.ok ?? true,
    headers: { get: (key: string) => (overrides.headers ?? {})[key.toLowerCase()] ?? null },
    blob: async () => new Blob(['xlsx-bytes']),
    json: async () => ({}),
  }
}

describe('ClientReportPage', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    localStorage.clear()
    mockFetchDefault()
    jest.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-url')
    jest.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
  })

  test('auto-fetches on mount with the default Booking Date criteria and date range, sending the auth token', async () => {
    localStorage.setItem('gs_token', 'tok-abc')
    render(<ClientReportPage />)

    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    const [url, options] = (global.fetch as jest.Mock).mock.calls[0]
    expect(url).toContain('/api/client-report?')
    expect(url).toContain('criteria=created_at')
    const { date_from, date_to } = defaultReportDateRange()
    expect(url).toContain(`date_from=${date_from}`)
    expect(url).toContain(`date_to=${date_to}`)
    expect(options.headers.Authorization).toBe('Bearer tok-abc')
  })

  test('renders grouped results from the { data: { client_data } } shape, normalizing dates, stripping comma-formatted numbers, and preferring raw_* fields', async () => {
    render(<ClientReportPage />)

    await waitForLoaded()
    const results = screen.getByTestId('client-report-results')
    expect(results).toHaveTextContent('Acme Corp')
    expect(results).toHaveTextContent('#BK-001')
    // parseDMY('05/Jan/26') -> '2026-01-05' -> fmtDate -> 'Jan 5, 2026'
    expect(results).toHaveTextContent('Jan 5, 2026')
    expect(results).toHaveTextContent('$5,000.00') // original_revenue, comma-stripped
    expect(results).toHaveTextContent('$200.00')    // raw_associate_fee preferred over associate_fee
    expect(results).toHaveTextContent('$150.00')    // raw_balance_due
  })

  test('handles client_data keyed by client id (the real API shape), not just an array', async () => {
    mockFetchDefault(() => Promise.resolve({
      ok: true,
      json: async () => ({
        data: {
          client_data: {
            '124': {
              name: 'Keyed Client',
              total_original_revenue: '10',
              total_current_revenue: '10',
              data: [{ id: 'BK-070' }],
            },
          },
        },
      }),
    }))
    render(<ClientReportPage />)

    await screen.findByText('#BK-070')
    expect(screen.getByTestId('client-report-results')).toHaveTextContent('Keyed Client')
  })

  test('shows a booking listed once per assigned associate as separate rows, and sums the subtotal from all of them', async () => {
    // The real API repeats a booking once per associate assigned to it, with each
    // copy carrying the same booking-level original_revenue. Every row the API
    // returns is shown as-is (no collapsing), and the subtotal is footed from
    // exactly those visible rows so it always matches what's on screen.
    mockFetchDefault(() => Promise.resolve({
      ok: true,
      json: async () => ({
        data: {
          client_data: {
            '8': {
              name: 'Federation of State Medical Boards',
              total_original_revenue: '51,928.20',
              total_current_revenue: '51,928.20',
              data: [
                { id: '004601', associate_id: 8, added_on: '29/Aug/26', property: 'Fairmont Copley Plaza', original_revenue_plain: '25,964.10', current_revenue_plain: '25,964.10' },
                { id: '004601', associate_id: 10, added_on: '29/Aug/26', property: 'Fairmont Copley Plaza', original_revenue_plain: '25,964.10', current_revenue_plain: '25,964.10' },
              ],
            },
          },
        },
      }),
    }))
    render(<ClientReportPage />)

    await screen.findAllByText('#004601')

    expect(screen.getAllByText('#004601')).toHaveLength(2)
    expect(screen.getByTestId('client-report-count')).toHaveTextContent('1 client · 2 bookings')

    const subtotal = screen.getByTestId('client-report-subtotal-0')
    expect(subtotal).toHaveTextContent('$51,928.20')
  })

  test('lists clients in alphabetical order (case-insensitive) regardless of API order', async () => {
    mockFetchDefault(() => Promise.resolve({
      ok: true,
      json: async () => ({
        data: {
          client_data: {
            '3': { name: 'zeta Group', total_original_revenue: '1', total_current_revenue: '1', data: [{ id: 'BK-Z' }] },
            '1': { name: 'Acme Corp',  total_original_revenue: '1', total_current_revenue: '1', data: [{ id: 'BK-A' }] },
            '2': { name: 'Midway Inc', total_original_revenue: '1', total_current_revenue: '1', data: [{ id: 'BK-M' }] },
          },
        },
      }),
    }))
    render(<ClientReportPage />)

    await screen.findByText('#BK-Z')
    expect(screen.getByTestId('client-report-group-0')).toHaveTextContent('Acme Corp')
    expect(screen.getByTestId('client-report-group-1')).toHaveTextContent('Midway Inc')
    expect(screen.getByTestId('client-report-group-2')).toHaveTextContent('zeta Group')
  })

  test('handles the { client_data: [...] } top-level shape', async () => {
    mockFetchDefault(() => Promise.resolve({
      ok: true,
      json: async () => ({ client_data: [{ name: 'Beta LLC', total_original_revenue: '1', total_current_revenue: '1', data: [{ id: 'BK-050' }] }] }),
    }))
    render(<ClientReportPage />)

    await screen.findByText('#BK-050')
    expect(screen.getByTestId('client-report-results')).toHaveTextContent('Beta LLC')
  })

  test('an unrecognized response shape resolves to an empty list instead of throwing', async () => {
    mockFetchDefault(() => Promise.resolve({ ok: true, json: async () => ([{ some: 'other-shape' }]) }))
    render(<ClientReportPage />)

    await waitFor(() => expect(screen.getByTestId('client-report-count')).toHaveTextContent('0 clients · 0 bookings'))
  })

  test('fee_received_date is passed through as-is, not reformatted via parseDMY, unlike the other three date fields', async () => {
    // parseDMY resolves a 2-digit year via a sliding window relative to the current year
    // (today's year is 2026), so '05/Jan/40' becomes 1940 through parseDMY (diff of 14 > 10
    // rolls back a century). But fee_received_date skips parseDMY on the page and goes
    // straight to fmtDate's native `new Date(...)`, which resolves 2-digit years via its own
    // fixed 0-49/50-99 rule instead — so the same raw '05/Jan/40' string becomes year 2040 there.
    // Reusing the identical raw value for both fields makes the diverging treatment visible.
    mockFetchDefault(() => Promise.resolve({
      ok: true,
      json: async () => ({
        data: {
          client_data: [{
            name: 'Acme Corp', total_original_revenue: '1', total_current_revenue: '1',
            data: [{ id: 'BK-060', added_on: '05/Jan/40', fee_received_date: '05/Jan/40' }],
          }],
        },
      }),
    }))
    render(<ClientReportPage />)

    await screen.findByText('#BK-060')
    const results = screen.getByTestId('client-report-results')
    expect(results).toHaveTextContent('Jan 5, 1940')  // added_on, via parseDMY's sliding window
    expect(results).toHaveTextContent('Jan 5, 2040')  // fee_received_date, via native Date parsing
  })

  test('shows the server error message on a failed fetch', async () => {
    mockFetchDefault(() => Promise.resolve({ ok: false, json: async () => ({ message: 'Failed to load report.' }) }))
    render(<ClientReportPage />)

    expect(await screen.findByTestId('client-report-error')).toHaveTextContent('Failed to load report.')
  })

  test('shows a generic error when the request throws', async () => {
    mockFetchDefault(() => Promise.reject(new Error('network down')))
    render(<ClientReportPage />)

    expect(await screen.findByTestId('client-report-error')).toHaveTextContent('Unable to reach the server.')
  })

  test('submitting with Program Start Date criteria clears the date range and sends criteria=start_date', async () => {
    render(<ClientReportPage />)
    await waitForLoaded()
    ;(global.fetch as jest.Mock).mockClear()

    await userEvent.click(screen.getByTestId('client-report-criteria-program_start'))
    await userEvent.click(screen.getByTestId('client-report-submit'))

    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    const [url] = (global.fetch as jest.Mock).mock.calls.at(-1)!
    expect(url).toContain('criteria=start_date')
    expect(url).not.toContain('date_from=')
    expect(url).not.toContain('date_to=')
  })

  test('picking "Today" on the From date picker sets the value and closes the popover', async () => {
    render(<ClientReportPage />)
    await waitForLoaded()

    await userEvent.click(screen.getByTestId('client-report-date_from'))
    await userEvent.click(screen.getByTestId('client-report-date_from-today'))

    expect(screen.queryByTestId('client-report-date_from-today')).not.toBeInTheDocument()
    const today = new Date()
    const expected = today.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    expect(screen.getByTestId('client-report-date_from')).toHaveTextContent(expected)
  })

  test('shows "Loading…" and disables the submit button while a request is in flight', async () => {
    let resolveFetch: (v: unknown) => void = () => {}
    mockFetchDefault(() => new Promise((resolve) => { resolveFetch = resolve }))
    render(<ClientReportPage />)

    expect(screen.getByTestId('client-report-submit')).toBeDisabled()
    expect(screen.getByTestId('client-report-submit')).toHaveTextContent('Loading…')

    resolveFetch({ ok: true, json: async () => ({ data: { client_data: [] } }) })
    await waitFor(() => expect(screen.getByTestId('client-report-submit')).not.toBeDisabled())
    expect(screen.getByTestId('client-report-submit')).toHaveTextContent('Submit')
  })

  test('Clear resets filters to defaults and hides the results', async () => {
    render(<ClientReportPage />)
    await waitForLoaded()

    await userEvent.click(screen.getByTestId('client-report-criteria-program_start'))
    await userEvent.click(screen.getByTestId('client-report-clear'))

    expect(screen.queryByTestId('client-report-results')).not.toBeInTheDocument()
    expect(screen.getByTestId('client-report-criteria-booking_date')).toBeChecked()
  })

  test('Export uses the filename from the Content-Disposition header when present', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/download')) {
        return Promise.resolve(mockBlobResponse({ headers: { 'content-disposition': 'attachment; filename="custom-client-export.xlsx"' } }))
      }
      return undefined
    })
    render(<ClientReportPage />)
    await waitForLoaded()

    const clickSpy = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    await userEvent.click(screen.getByTestId('client-report-export'))

    await waitFor(() => expect(clickSpy).toHaveBeenCalledTimes(1))
    const anchor = clickSpy.mock.instances[0] as HTMLAnchorElement
    expect(anchor.download).toBe('custom-client-export.xlsx')
    expect(anchor.href).toBe('blob:mock-url')
    clickSpy.mockRestore()
  })

  test('Export falls back to client-report-<from>-<to>.xlsx when no Content-Disposition header is present', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/download')) return Promise.resolve(mockBlobResponse())
      return undefined
    })
    render(<ClientReportPage />)
    await waitForLoaded()

    const clickSpy = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    await userEvent.click(screen.getByTestId('client-report-export'))

    await waitFor(() => expect(clickSpy).toHaveBeenCalledTimes(1))
    const anchor = clickSpy.mock.instances[0] as HTMLAnchorElement
    const { date_from, date_to } = defaultReportDateRange()
    expect(anchor.download).toBe(`client-report-${date_from}-${date_to}.xlsx`)
    clickSpy.mockRestore()
  })

  test('Export falls back to the default filename when the Content-Disposition filename is an empty string (the `||` fallback fires, unlike City-State\'s `??` gap)', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/download')) {
        return Promise.resolve(mockBlobResponse({ headers: { 'content-disposition': 'attachment; filename=""' } }))
      }
      return undefined
    })
    render(<ClientReportPage />)
    await waitForLoaded()

    const clickSpy = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    await userEvent.click(screen.getByTestId('client-report-export'))

    await waitFor(() => expect(clickSpy).toHaveBeenCalledTimes(1))
    const anchor = clickSpy.mock.instances[0] as HTMLAnchorElement
    const { date_from, date_to } = defaultReportDateRange()
    expect(anchor.download).toBe(`client-report-${date_from}-${date_to}.xlsx`)
    clickSpy.mockRestore()
  })

  test('shows the server error message when export fails', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/download')) return Promise.resolve({ ok: false, json: async () => ({ message: 'Export failed.' }) })
      return undefined
    })
    render(<ClientReportPage />)
    await waitForLoaded()

    await userEvent.click(screen.getByTestId('client-report-export'))
    expect(await screen.findByTestId('client-report-error')).toHaveTextContent('Export failed.')
  })

  test('shows a generic error when the export request throws', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/download')) return Promise.reject(new Error('network down'))
      return undefined
    })
    render(<ClientReportPage />)
    await waitForLoaded()

    await userEvent.click(screen.getByTestId('client-report-export'))
    expect(await screen.findByTestId('client-report-error')).toHaveTextContent('Export failed. Unable to reach the server.')
  })
})
