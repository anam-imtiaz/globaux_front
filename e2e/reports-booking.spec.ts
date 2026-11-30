import { test, expect } from '@playwright/test'
import { loginAs } from './utils'

const US_ROW = {
  booking_id: 'BK-001', booking_date: '2026-01-05', property: 'Grand Hyatt Dubai', client: 'Acme Corp',
  start_date: '2026-02-01', end_date: '2026-02-10', original_quantity: 10, original_revenue: 5000,
  placement_fee_pct: 15, total_fee: 750, current_quantity: 8, current_revenue: 4000,
  total_fee_received: 600, fee_received_date: '2026-02-15', leadership_fee: 100, team_pct: 5,
  revenue_associate: 'Jane Doe', associate_fee: 200, associate_fee_received: 150, balance_due: 150, ar_status: 'paid',
}
const INTL_ROW = { ...US_ROW, booking_id: 'BK-002', property: 'Ritz Carlton Riyadh' }

type JsonMock = { status?: number; body?: unknown }

// The report request always carries a query string (criteria/date_from/date_to/booking_id),
// so a plain mockJson('/api/booking-report', ...) suffix match would never hit it — match
// with a trailing wildcard instead, mirroring the pattern used by the other report/list specs.
async function mockBookingReport(
  page: import('@playwright/test').Page,
  response: JsonMock | ((request: import('@playwright/test').Request) => JsonMock),
) {
  await page.route('**/api/booking-report?**', (route) => {
    const resolved = typeof response === 'function' ? response(route.request()) : response
    return route.fulfill({
      status: resolved.status ?? 200,
      contentType: 'application/json',
      body: JSON.stringify(resolved.body ?? {}),
    })
  })
}

test.describe('Booking Report', () => {
  test('shows a 403 panel instead of the report when lacking booking-report.view permission', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: [] } })

    await page.goto('/reports/booking')

    await expect(page.getByText('Access Denied')).toBeVisible()
    await expect(page.getByTestId('booking-report-submit')).toHaveCount(0)
  })

  test('auto-loads the report on page load with the default Booking Date criteria', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['booking-report.view'] } })
    let requestedUrl = ''
    await mockBookingReport(page, (req) => {
      requestedUrl = req.url()
      return { body: { us_bookings: [US_ROW], international_bookings: [INTL_ROW] } }
    })

    await page.goto('/reports/booking')

    await expect(page.getByTestId('booking-report-us-section')).toContainText('BK-001')
    await expect(page.getByTestId('booking-report-intl-section')).toContainText('BK-002')
    expect(requestedUrl).toContain('criteria=created_at')
  })

  test('shows the server error message when the report request fails', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['booking-report.view'] } })
    await mockBookingReport(page, { status: 500, body: { message: 'Failed to load report.' } })

    await page.goto('/reports/booking')

    await expect(page.getByTestId('booking-report-error')).toHaveText('Failed to load report.')
  })

  test('switching to Booking ID criteria hides the date pickers and searches by booking_id', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['booking-report.view'] } })
    await mockBookingReport(page, { body: { us_bookings: [], international_bookings: [] } })

    await page.goto('/reports/booking')
    await expect(page.getByTestId('booking-report-us-section')).toBeVisible()

    await page.getByTestId('booking-report-criteria-booking_id').click()
    await expect(page.getByTestId('booking-report-date_from')).toHaveCount(0)
    await page.getByTestId('booking-report-booking_id').fill('BK-001')

    let requestedUrl = ''
    await mockBookingReport(page, (req) => {
      requestedUrl = req.url()
      return { body: { us_bookings: [US_ROW], international_bookings: [] } }
    })
    await page.getByTestId('booking-report-submit').click()

    await expect(page.getByTestId('booking-report-us-section')).toContainText('BK-001')
    expect(requestedUrl).toContain('booking_id=BK-001')
    expect(requestedUrl).not.toContain('date_from')
    expect(requestedUrl).not.toContain('criteria=')
  })

  test('switching to Program Start criteria searches by start_date', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['booking-report.view'] } })
    await mockBookingReport(page, { body: { us_bookings: [], international_bookings: [] } })

    await page.goto('/reports/booking')
    await expect(page.getByTestId('booking-report-us-section')).toBeVisible()

    await page.getByTestId('booking-report-criteria-program_start').click()

    let requestedUrl = ''
    await mockBookingReport(page, (req) => {
      requestedUrl = req.url()
      return { body: { us_bookings: [], international_bookings: [] } }
    })
    await page.getByTestId('booking-report-submit').click()

    await expect(page.getByTestId('booking-report-us-section')).toBeVisible()
    expect(requestedUrl).toContain('criteria=start_date')
  })

  test('picking This month on the From date picker sets the field and closes the calendar', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['booking-report.view'] } })
    await mockBookingReport(page, { body: { us_bookings: [], international_bookings: [] } })

    await page.goto('/reports/booking')
    await expect(page.getByTestId('booking-report-us-section')).toBeVisible()

    await page.getByTestId('booking-report-date_from').click()
    await page.getByTestId('booking-report-date_from-current').click()

    await expect(page.getByTestId('booking-report-date_from-current')).toHaveCount(0)
    const today = new Date()
    const expected = today.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
    await expect(page.getByTestId('booking-report-date_from')).toContainText(expected)
  })

  test('Clear resets the criteria to Booking Date and hides the results', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['booking-report.view'] } })
    await mockBookingReport(page, { body: { us_bookings: [US_ROW], international_bookings: [] } })

    await page.goto('/reports/booking')
    await expect(page.getByTestId('booking-report-us-section')).toBeVisible()

    await page.getByTestId('booking-report-criteria-booking_id').click()
    await page.getByTestId('booking-report-clear').click()

    await expect(page.getByTestId('booking-report-us-section')).toHaveCount(0)
    await expect(page.getByTestId('booking-report-criteria-booking_date')).toBeChecked()
  })

  test('Export CSV is disabled when the report has zero rows, and enabled once rows load', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['booking-report.view'] } })
    await mockBookingReport(page, { body: { us_bookings: [], international_bookings: [] } })

    await page.goto('/reports/booking')
    await expect(page.getByTestId('booking-report-us-section')).toBeVisible()
    await expect(page.getByTestId('booking-report-export')).toBeDisabled()

    await mockBookingReport(page, { body: { us_bookings: [US_ROW], international_bookings: [] } })
    await page.getByTestId('booking-report-submit').click()

    await expect(page.getByTestId('booking-report-us-section')).toContainText('BK-001')
    await expect(page.getByTestId('booking-report-export')).toBeEnabled()
  })

  test('Export CSV downloads a file named booking-report-<today>.csv', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['booking-report.view'] } })
    await mockBookingReport(page, { body: { us_bookings: [US_ROW], international_bookings: [INTL_ROW] } })

    await page.goto('/reports/booking')
    await expect(page.getByTestId('booking-report-us-section')).toContainText('BK-001')

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('booking-report-export').click(),
    ])

    const todayStr = new Date().toISOString().slice(0, 10)
    expect(download.suggestedFilename()).toBe(`booking-report-${todayStr}.csv`)
  })
})
