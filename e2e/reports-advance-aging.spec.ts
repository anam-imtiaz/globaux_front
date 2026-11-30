import { test, expect } from '@playwright/test'
import { loginAs } from './utils'

const ROW = {
  first_name: 'Jane', last_name: 'Doe', event_id: 'EVT-001',
  added_on: '2026-01-05', start_date: '2026-02-01', end_date: '2026-02-10',
  program_term: 'Net 30', event_title: 'Spring Gala', client: 'Acme Corp', property: 'Grand Hyatt Dubai',
  sales_contact: 'John Smith', sales_phone: '555-1234', sales_email: 'john@example.com',
  program_revenue: 5000, advance_placement_fee: 750, placement_fee_due: 150,
}
const GROUP = { name: 'Jane Doe', data: [ROW] }

type JsonMock = { status?: number; body?: unknown }

// The report request always carries a query string (start/end), so a plain
// mockJson('/api/advance-aging-report', ...) suffix match would never hit it — match
// with a trailing wildcard instead, mirroring the pattern used by the booking report spec.
async function mockAdvanceAgingReport(
  page: import('@playwright/test').Page,
  response: JsonMock | ((request: import('@playwright/test').Request) => JsonMock),
) {
  await page.route('**/api/advance-aging-report?**', (route) => {
    const resolved = typeof response === 'function' ? response(route.request()) : response
    return route.fulfill({
      status: resolved.status ?? 200,
      contentType: 'application/json',
      body: JSON.stringify(resolved.body ?? {}),
    })
  })
}

async function mockAdvanceAgingReportDownload(
  page: import('@playwright/test').Page,
  response: JsonMock | ((request: import('@playwright/test').Request) => JsonMock),
) {
  await page.route('**/api/advance-aging-report/download?**', (route) => {
    const resolved = typeof response === 'function' ? response(route.request()) : response
    return route.fulfill({
      status: resolved.status ?? 200,
      contentType: 'application/json',
      body: JSON.stringify(resolved.body ?? {}),
    })
  })
}

test.describe('Advance Aging Report', () => {
  test('shows a 403 panel instead of the report when lacking reports/advance-aging.view permission', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: [] } })

    await page.goto('/reports/advance-aging')

    await expect(page.getByText('Access Denied')).toBeVisible()
    await expect(page.getByTestId('advance-aging-report-submit')).toHaveCount(0)
  })

  test('auto-loads the report on page load with the default 30/90 day range', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['reports/advance-aging.view'] } })
    let requestedUrl = ''
    await mockAdvanceAgingReport(page, (req) => {
      requestedUrl = req.url()
      return { body: { data: { advance_aging_data: [GROUP] } } }
    })

    await page.goto('/reports/advance-aging')

    await expect(page.getByTestId('advance-aging-report-results')).toContainText('EVT-001')
    expect(requestedUrl).toContain('start=30')
    expect(requestedUrl).toContain('end=90')
  })

  test('shows the server error message when the report request fails', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['reports/advance-aging.view'] } })
    await mockAdvanceAgingReport(page, { status: 500, body: { message: 'Failed to load report.' } })

    await page.goto('/reports/advance-aging')

    await expect(page.getByTestId('advance-aging-report-error')).toHaveText('Failed to load report.')
  })

  test('submitting with edited Aging Of / Days values re-fetches with the new range', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['reports/advance-aging.view'] } })
    await mockAdvanceAgingReport(page, { body: { data: { advance_aging_data: [] } } })

    await page.goto('/reports/advance-aging')
    await expect(page.getByTestId('advance-aging-report-results')).toBeVisible()

    await page.getByTestId('advance-aging-report-aging_from').fill('15')
    await page.getByTestId('advance-aging-report-aging_to').fill('45')

    let requestedUrl = ''
    await mockAdvanceAgingReport(page, (req) => {
      requestedUrl = req.url()
      return { body: { data: { advance_aging_data: [GROUP] } } }
    })
    await page.getByTestId('advance-aging-report-submit').click()

    await expect(page.getByTestId('advance-aging-report-results')).toContainText('EVT-001')
    expect(requestedUrl).toContain('start=15')
    expect(requestedUrl).toContain('end=45')
  })

  test('Clear resets the filters to 30/90 and hides the results', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['reports/advance-aging.view'] } })
    await mockAdvanceAgingReport(page, { body: { data: { advance_aging_data: [GROUP] } } })

    await page.goto('/reports/advance-aging')
    await expect(page.getByTestId('advance-aging-report-results')).toBeVisible()

    await page.getByTestId('advance-aging-report-aging_from').fill('15')
    await page.getByTestId('advance-aging-report-clear').click()

    await expect(page.getByTestId('advance-aging-report-results')).toHaveCount(0)
    await expect(page.getByTestId('advance-aging-report-aging_from')).toHaveValue('30')
    await expect(page.getByTestId('advance-aging-report-aging_to')).toHaveValue('90')
  })

  test('Export downloads a file named advance-aging-report-<from>-<to>.xlsx', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['reports/advance-aging.view'] } })
    await mockAdvanceAgingReport(page, { body: { data: { advance_aging_data: [GROUP] } } })
    await mockAdvanceAgingReportDownload(page, { body: { url: `${baseURL}/advance-aging.xlsx` } })

    await page.goto('/reports/advance-aging')
    await expect(page.getByTestId('advance-aging-report-results')).toContainText('EVT-001')

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('advance-aging-report-export').click(),
    ])

    expect(download.suggestedFilename()).toBe('advance-aging-report-30-90.xlsx')
  })

  test('shows an export error and does not download when no file URL is returned', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['reports/advance-aging.view'] } })
    await mockAdvanceAgingReport(page, { body: { data: { advance_aging_data: [GROUP] } } })
    await mockAdvanceAgingReportDownload(page, { body: {} })

    await page.goto('/reports/advance-aging')
    await expect(page.getByTestId('advance-aging-report-results')).toContainText('EVT-001')

    await page.getByTestId('advance-aging-report-export').click()

    await expect(page.getByTestId('advance-aging-report-error')).toHaveText('Export failed: no file URL returned.')
  })
})
