import { test, expect } from '@playwright/test'
import { loginAs } from './utils'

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

type JsonMock = { status?: number; body?: unknown }

// The report request always carries a query string (criteria/date_from/date_to), so a plain
// mockJson('/api/brand-report', ...) suffix match would never hit it — match with a trailing
// wildcard instead, mirroring the pattern used by the other report specs.
async function mockBrandReport(
  page: import('@playwright/test').Page,
  response: JsonMock | ((request: import('@playwright/test').Request) => JsonMock),
) {
  await page.route('**/api/brand-report?**', (route) => {
    const resolved = typeof response === 'function' ? response(route.request()) : response
    return route.fulfill({
      status: resolved.status ?? 200,
      contentType: 'application/json',
      body: JSON.stringify(resolved.body ?? {}),
    })
  })
}

async function mockBrandReportDownload(
  page: import('@playwright/test').Page,
  opts: { status?: number; contentDisposition?: string; body?: unknown } = {},
) {
  await page.route('**/api/brand-report/download?**', (route) => {
    if (opts.body !== undefined) {
      return route.fulfill({
        status: opts.status ?? 200,
        contentType: 'application/json',
        body: JSON.stringify(opts.body),
      })
    }
    return route.fulfill({
      status: opts.status ?? 200,
      contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      headers: opts.contentDisposition ? { 'content-disposition': opts.contentDisposition } : {},
      body: 'xlsx-bytes',
    })
  })
}

test.describe('Brand Report', () => {
  test('shows a 403 panel instead of the report when lacking reports/brand.view permission', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: [] } })

    await page.goto('/reports/brand')

    await expect(page.getByText('Access Denied')).toBeVisible()
    await expect(page.getByTestId('brand-report-submit')).toHaveCount(0)
  })

  test('auto-loads the report on page load with the default Booking Date criteria', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['reports/brand.view'] } })
    let requestedUrl = ''
    await mockBrandReport(page, (req) => {
      requestedUrl = req.url()
      return { body: { data: { brand_data: [BRAND] } } }
    })

    await page.goto('/reports/brand')

    await expect(page.getByTestId('brand-report-results')).toContainText('BK-001')
    await expect(page.getByTestId('brand-report-results')).toContainText('Hyatt')
    expect(requestedUrl).toContain('criteria=created_at')
  })

  test('shows the server error message when the report request fails', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['reports/brand.view'] } })
    await mockBrandReport(page, { status: 500, body: { message: 'Failed to load report.' } })

    await page.goto('/reports/brand')

    await expect(page.getByTestId('brand-report-error')).toHaveText('Failed to load report.')
  })

  test('switching to Program Start Date criteria clears the date range and searches by start_date', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['reports/brand.view'] } })
    await mockBrandReport(page, { body: { data: { brand_data: [] } } })

    await page.goto('/reports/brand')
    await expect(page.getByTestId('brand-report-results')).toBeVisible()

    await page.getByTestId('brand-report-criteria-program_start').click()

    let requestedUrl = ''
    await mockBrandReport(page, (req) => {
      requestedUrl = req.url()
      return { body: { data: { brand_data: [] } } }
    })
    await page.getByTestId('brand-report-submit').click()

    expect(requestedUrl).toContain('criteria=start_date')
    expect(requestedUrl).not.toContain('date_from=')
    expect(requestedUrl).not.toContain('date_to=')
  })

  test('picking This month on the From date picker sets the field and closes the calendar', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['reports/brand.view'] } })
    await mockBrandReport(page, { body: { data: { brand_data: [] } } })

    await page.goto('/reports/brand')
    await expect(page.getByTestId('brand-report-results')).toBeVisible()

    await page.getByTestId('brand-report-date_from').click()
    await page.getByTestId('brand-report-date_from-current').click()

    await expect(page.getByTestId('brand-report-date_from-current')).toHaveCount(0)
    const today = new Date()
    const expected = today.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
    await expect(page.getByTestId('brand-report-date_from')).toContainText(expected)
  })

  test('Clear resets the criteria to Booking Date and hides the results', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['reports/brand.view'] } })
    await mockBrandReport(page, { body: { data: { brand_data: [BRAND] } } })

    await page.goto('/reports/brand')
    await expect(page.getByTestId('brand-report-results')).toBeVisible()

    await page.getByTestId('brand-report-criteria-program_start').click()
    await page.getByTestId('brand-report-clear').click()

    await expect(page.getByTestId('brand-report-results')).toHaveCount(0)
    await expect(page.getByTestId('brand-report-criteria-booking_date')).toBeChecked()
  })

  test('Export is enabled even with zero rows and downloads using the Content-Disposition filename', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['reports/brand.view'] } })
    await mockBrandReport(page, { body: { data: { brand_data: [] } } })
    await mockBrandReportDownload(page, { contentDisposition: 'attachment; filename="custom-brand-export.xlsx"' })

    await page.goto('/reports/brand')
    await expect(page.getByTestId('brand-report-count')).toHaveText('0 brands · 0 bookings')
    await expect(page.getByTestId('brand-report-export')).toBeEnabled()

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('brand-report-export').click(),
    ])

    expect(download.suggestedFilename()).toBe('custom-brand-export.xlsx')
  })

  test('Export falls back to brand-report-<from>-<to>.xlsx when no filename header is present', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['reports/brand.view'] } })
    await mockBrandReport(page, { body: { data: { brand_data: [BRAND] } } })
    await mockBrandReportDownload(page, {})

    await page.goto('/reports/brand')
    await expect(page.getByTestId('brand-report-results')).toContainText('BK-001')

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('brand-report-export').click(),
    ])

    expect(download.suggestedFilename()).toMatch(/^brand-report-\d{4}-\d{2}-\d{2}-\d{4}-\d{2}-\d{2}\.xlsx$/)
  })

  test('shows the server error message when export fails', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['reports/brand.view'] } })
    await mockBrandReport(page, { body: { data: { brand_data: [BRAND] } } })
    await mockBrandReportDownload(page, { status: 500, body: { message: 'Export failed.' } })

    await page.goto('/reports/brand')
    await expect(page.getByTestId('brand-report-results')).toContainText('BK-001')

    await page.getByTestId('brand-report-export').click()

    await expect(page.getByTestId('brand-report-error')).toHaveText('Export failed.')
  })
})
