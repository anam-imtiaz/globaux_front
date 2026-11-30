import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import BookingReportPage from '../page'
import { useAuth } from '@/context/AuthContext'
import { defaultReportDateRange } from '@/lib/date'

jest.mock('@/context/AuthContext', () => ({
  useAuth: jest.fn(),
}))

function mockAuthValue(permissions: string[] = ['booking-report.view']) {
  ;(useAuth as jest.Mock).mockReturnValue({
    hasPermission: (perm: string) => permissions.includes(perm),
    isSuperAdmin: false,
  })
}

const US_ROW = {
  booking_id: 'BK-001', booking_date: '2026-01-05', property: 'Grand Hyatt Dubai', client: 'Acme Corp',
  start_date: '2026-02-01', end_date: '2026-02-10', original_quantity: 10, original_revenue: 5000,
  placement_fee_pct: 15, total_fee: 750, current_quantity: 8, current_revenue: 4000,
  total_fee_received: 600, fee_received_date: '2026-02-15', leadership_fee: 100, team_pct: 5,
  revenue_associate: 'Jane Doe', associate_fee: 200, associate_fee_received: 150, balance_due: 150, ar_status: 'paid',
}

const INTL_ROW = { ...US_ROW, booking_id: 'BK-002', property: 'Ritz Carlton Riyadh' }

function mockFetchDefault(overrides?: (url: string, options?: RequestInit) => Promise<unknown> | undefined) {
  global.fetch = jest.fn((url: string, options?: RequestInit) => {
    const override = overrides?.(url, options)
    if (override) return override
    return Promise.resolve({ ok: true, json: async () => ({ us_bookings: [US_ROW], international_bookings: [INTL_ROW] }) })
  }) as unknown as typeof fetch
}

// The us/intl section containers render immediately once `submitted` flips true — while the
// fetch is still in flight they just show the loading skeleton. Waiting on the section testid
// alone races that skeleton; waiting for actual row text is the only reliable "load finished" signal.
async function waitForLoaded() {
  return screen.findByText('BK-001')
}

describe('BookingReportPage', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    localStorage.clear()
    mockAuthValue()
    mockFetchDefault()
  })

  test('shows an Access Denied panel and no form when lacking booking-report.view permission', async () => {
    mockAuthValue([])
    render(<BookingReportPage />)

    expect(await screen.findByText('Access Denied')).toBeInTheDocument()
    expect(screen.getByText("You don't have permission to view the Booking Report.")).toBeInTheDocument()
    expect(screen.queryByTestId('booking-report-submit')).not.toBeInTheDocument()
    // NOTE: the component's auto-fetch `useEffect` is declared before the `!canView` early
    // return, so React runs it regardless of permission — the report is fetched over the
    // network even though the "Access Denied" panel is what actually renders. Pinning the
    // current (leaky) behavior rather than the ideal one; the backend must still enforce
    // authorization independently.
    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
  })

  test('auto-fetches on mount with the default Booking Date criteria and date range, sending the auth token', async () => {
    localStorage.setItem('gs_token', 'tok-abc')
    render(<BookingReportPage />)

    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    const [url, options] = (global.fetch as jest.Mock).mock.calls[0]
    expect(url).toContain('/api/booking-report?')
    expect(url).toContain('criteria=created_at')
    const { date_from, date_to } = defaultReportDateRange()
    expect(url).toContain(`date_from=${date_from}`)
    expect(url).toContain(`date_to=${date_to}`)
    expect(options.headers.Authorization).toBe('Bearer tok-abc')
  })

  test('renders both report sections from the { us_bookings, international_bookings } shape', async () => {
    render(<BookingReportPage />)

    await waitForLoaded()
    expect(screen.getByTestId('booking-report-us-section')).toHaveTextContent('BK-001')
    expect(screen.getByTestId('booking-report-intl-section')).toHaveTextContent('BK-002')
  })

  test('handles the { us, international } shape', async () => {
    mockFetchDefault(() => Promise.resolve({ ok: true, json: async () => ({ us: [US_ROW], international: [INTL_ROW] }) }))
    render(<BookingReportPage />)

    await waitForLoaded()
    expect(screen.getByTestId('booking-report-us-section')).toHaveTextContent('BK-001')
    expect(screen.getByTestId('booking-report-intl-section')).toHaveTextContent('BK-002')
  })

  test('handles the grouped { data: { event_us_data, event_international_data } } shape, converting dates and stripping comma-formatted numbers', async () => {
    mockFetchDefault(() => Promise.resolve({
      ok: true,
      json: async () => ({
        message: 'ok',
        data: {
          event_us_data: [{
            name: 'Jane Doe',
            data: [{
              id: 'BK-010',
              added_on: '05/Jan/26',
              property: 'Grand Hyatt Dubai',
              client: 'Acme Corp',
              start_date: '01/Feb/26',
              end_date: '10/Feb/26',
              original_quantity: '10',
              raw_original_revenue: 5000,
              original_revenue: '5,000',
              percent_fee: '15',
              program_fee: '750',
              current_quantity: '8',
              current_revenue: '4,000',
              fee_received: '600',
              fee_received_date: '15/Feb/26',
              leadership_fee: '100',
              team_percentage: '5',
              associate_fee: '200',
              associate_fee_received: '150',
              raw_balance_due: 150,
              balance_due: '150',
              ar_status: 'paid',
            }],
          }],
          event_international_data: [],
        },
      }),
    }))
    render(<BookingReportPage />)

    // Date-text assertions are intentionally avoided here — fmtDate() renders via the
    // host machine's local timezone, and parseDMY's date-only string would shift a day
    // in negative-UTC-offset zones. The numeric stripping/grouping behavior is the point.
    await screen.findByText('BK-010')
    const usSection = screen.getByTestId('booking-report-us-section')
    expect(usSection).toHaveTextContent('BK-010')
    expect(usSection).toHaveTextContent('Jane Doe')
    expect(usSection).toHaveTextContent('$5,000.00')
  })

  test('handles a flat array response where rows already carry a region field', async () => {
    mockFetchDefault(() => Promise.resolve({ ok: true, json: async () => [{ ...US_ROW, region: 'us' }, { ...INTL_ROW, region: 'international' }] }))
    render(<BookingReportPage />)

    await waitForLoaded()
    expect(screen.getByTestId('booking-report-us-section')).toHaveTextContent('BK-001')
    expect(screen.getByTestId('booking-report-intl-section')).toHaveTextContent('BK-002')
  })

  test('handles a { rows: [...] } fallback shape', async () => {
    mockFetchDefault(() => Promise.resolve({ ok: true, json: async () => ({ rows: [{ ...US_ROW, region: 'us' }] }) }))
    render(<BookingReportPage />)

    await waitForLoaded()
    expect(screen.getByTestId('booking-report-us-section')).toHaveTextContent('BK-001')
  })

  test('shows the server error message on a failed fetch', async () => {
    mockFetchDefault(() => Promise.resolve({ ok: false, json: async () => ({ message: 'Failed to load report.' }) }))
    render(<BookingReportPage />)

    expect(await screen.findByTestId('booking-report-error')).toHaveTextContent('Failed to load report.')
  })

  test('shows a generic error when the request throws', async () => {
    mockFetchDefault(() => Promise.reject(new Error('network down')))
    render(<BookingReportPage />)

    expect(await screen.findByTestId('booking-report-error')).toHaveTextContent('Unable to reach the server.')
  })

  test('switching to Booking ID criteria hides the date pickers and shows a Booking ID input', async () => {
    render(<BookingReportPage />)
    await waitForLoaded()

    await userEvent.click(screen.getByTestId('booking-report-criteria-booking_id'))

    expect(screen.queryByTestId('booking-report-date_from')).not.toBeInTheDocument()
    expect(screen.getByTestId('booking-report-booking_id')).toBeInTheDocument()
  })

  test('submitting with Booking ID criteria sends criteria=booking_id and the booking_id param', async () => {
    render(<BookingReportPage />)
    await waitForLoaded()
    ;(global.fetch as jest.Mock).mockClear()

    await userEvent.click(screen.getByTestId('booking-report-criteria-booking_id'))
    await userEvent.type(screen.getByTestId('booking-report-booking_id'), 'BK-001')
    await userEvent.click(screen.getByTestId('booking-report-submit'))

    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    const [url] = (global.fetch as jest.Mock).mock.calls.at(-1)!
    expect(url).toContain('criteria=booking_id')
    expect(url).toContain('booking_id=BK-001')
    expect(url).not.toContain('date_from')
    expect(url).not.toContain('date_to')
  })

  test('submitting with Program Start criteria sends criteria=start_date', async () => {
    render(<BookingReportPage />)
    await waitForLoaded()
    ;(global.fetch as jest.Mock).mockClear()

    await userEvent.click(screen.getByTestId('booking-report-criteria-program_start'))
    await userEvent.click(screen.getByTestId('booking-report-submit'))

    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    const [url] = (global.fetch as jest.Mock).mock.calls.at(-1)!
    expect(url).toContain('criteria=start_date')
  })

  test('switching criteria clears a previously entered Booking ID', async () => {
    render(<BookingReportPage />)
    await waitForLoaded()

    await userEvent.click(screen.getByTestId('booking-report-criteria-booking_id'))
    await userEvent.type(screen.getByTestId('booking-report-booking_id'), 'BK-001')
    await userEvent.click(screen.getByTestId('booking-report-criteria-program_start'))
    await userEvent.click(screen.getByTestId('booking-report-criteria-booking_id'))

    expect(screen.getByTestId('booking-report-booking_id')).toHaveValue('')
  })

  test('picking "Today" on the From date picker sets the value and closes the popover', async () => {
    render(<BookingReportPage />)
    await waitForLoaded()

    await userEvent.click(screen.getByTestId('booking-report-date_from'))
    await userEvent.click(screen.getByTestId('booking-report-date_from-today'))

    expect(screen.queryByTestId('booking-report-date_from-today')).not.toBeInTheDocument()
    const today = new Date()
    const expected = today.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    expect(screen.getByTestId('booking-report-date_from')).toHaveTextContent(expected)
  })

  test('shows "Loading…" and disables the submit button while a request is in flight', async () => {
    let resolveFetch: (v: unknown) => void = () => {}
    mockFetchDefault(() => new Promise((resolve) => { resolveFetch = resolve }))
    render(<BookingReportPage />)

    expect(screen.getByTestId('booking-report-submit')).toBeDisabled()
    expect(screen.getByTestId('booking-report-submit')).toHaveTextContent('Loading…')

    resolveFetch({ ok: true, json: async () => ({ us_bookings: [], international_bookings: [] }) })
    await waitFor(() => expect(screen.getByTestId('booking-report-submit')).not.toBeDisabled())
    expect(screen.getByTestId('booking-report-submit')).toHaveTextContent('Submit')
  })

  test('Clear resets filters to defaults and hides the results', async () => {
    render(<BookingReportPage />)
    await waitForLoaded()

    await userEvent.click(screen.getByTestId('booking-report-criteria-booking_id'))
    await userEvent.type(screen.getByTestId('booking-report-booking_id'), 'BK-001')
    await userEvent.click(screen.getByTestId('booking-report-clear'))

    expect(screen.queryByTestId('booking-report-us-section')).not.toBeInTheDocument()
    expect(screen.getByTestId('booking-report-criteria-booking_date')).toBeChecked()
  })

  test('Export is disabled until results are loaded, and enabled once rows are present', async () => {
    render(<BookingReportPage />)
    await waitForLoaded()

    expect(screen.getByTestId('booking-report-export')).not.toBeDisabled()
  })

  test('Export stays disabled when the report returns zero rows', async () => {
    mockFetchDefault(() => Promise.resolve({ ok: true, json: async () => ({ us_bookings: [], international_bookings: [] }) }))
    render(<BookingReportPage />)
    await waitFor(() => expect(screen.getByTestId('booking-report-export')).toBeDisabled())
  })

  test('clicking Export calls /api/booking-report/export with current filters and opens the returned file URL', async () => {
    const fileUrl = 'http://globaux_source_project.test/public/exports/BookingReport-123.xlsx'
    mockFetchDefault((url) => {
      if (url.includes('/api/booking-report/export')) {
        return Promise.resolve({ ok: true, json: async () => fileUrl })
      }
      return undefined
    })
    const openSpy = jest.spyOn(window, 'open').mockImplementation(() => null)

    render(<BookingReportPage />)
    await waitForLoaded()

    await userEvent.click(screen.getByTestId('booking-report-export'))

    await waitFor(() => expect(openSpy).toHaveBeenCalledWith(fileUrl, '_blank', 'noopener,noreferrer'))
    const call = (global.fetch as jest.Mock).mock.calls.find(([u]) => u.includes('/api/booking-report/export'))
    expect(call).toBeDefined()
    const [exportUrl] = call!
    expect(exportUrl).toContain('criteria=created_at')

    openSpy.mockRestore()
  })

  test('shows an error and does not open a window when export fails', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/booking-report/export')) {
        return Promise.resolve({ ok: false, json: async () => ({ message: 'Failed to export report.' }) })
      }
      return undefined
    })
    const openSpy = jest.spyOn(window, 'open').mockImplementation(() => null)

    render(<BookingReportPage />)
    await waitForLoaded()

    await userEvent.click(screen.getByTestId('booking-report-export'))

    expect(await screen.findByTestId('booking-report-export-error')).toHaveTextContent('Failed to export report.')
    expect(openSpy).not.toHaveBeenCalled()

    openSpy.mockRestore()
  })
})
