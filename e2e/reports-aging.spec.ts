import { test, expect } from '@playwright/test'
import { loginAs } from './utils'

const ROW = {
  id: 'BK-001', added_on: '05/Jan/26', start_date: '01/Feb/26', end_date: '10/Feb/26',
  program_term: 'Net 30', event_title: 'Spring Gala', client: 'Acme Corp', property: 'Grand Hyatt Dubai',
  sales_contact: 'John Smith', sales_phone: '555-1234', sales_email: 'john@example.com',
  percent_fee: 15, program_revenue: 5000, placement_fee: 750, placement_fee_received: 600,
  placement_fee_outstanding: 150, team_percentage: 5,
}
const GROUP = { name: 'Jane Doe', data: [ROW] }

type JsonMock = { status?: number; body?: unknown }

// The report request always carries a query string (start/end), so a plain
// mockJson('/api/aging-report', ...) suffix match would never hit it — match with
// a trailing wildcard instead, mirroring the pattern used by the booking report spec.
async function mockAgingReport(
  page: import('@playwright/test').Page,
  response: JsonMock | ((request: import('@playwright/test').Request) => JsonMock),
) {
  await page.route('**/api/aging-report?**', (route) => {
    const resolved = typeof response === 'function' ? response(route.request()) : response
    return route.fulfill({
      status: resolved.status ?? 200,
      contentType: 'application/json',
      body: JSON.stringify(resolved.body ?? {}),
    })
  })
}

async function mockAgingReportDownload(
  page: import('@playwright/test').Page,
  response: JsonMock | ((request: import('@playwright/test').Request) => JsonMock),
) {
  await page.route('**/api/aging-report/download?**', (route) => {
    const resolved = typeof response === 'function' ? response(route.request()) : response
    return route.fulfill({
      status: resolved.status ?? 200,
      contentType: 'application/json',
      body: JSON.stringify(resolved.body ?? {}),
    })
  })
}

test.describe('Aging Report', () => {
  test('shows a 403 panel instead of the report when lacking reports/aging.view permission', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: [] } })

    await page.goto('/reports/aging')

    await expect(page.getByText('Access Denied')).toBeVisible()
    await expect(page.getByTestId('aging-report-submit')).toHaveCount(0)
  })

  test('auto-loads the report on page load with the default 30/90 day range', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['reports/aging.view'] } })
    let requestedUrl = ''
    await mockAgingReport(page, (req) => {
      requestedUrl = req.url()
      return { body: { data: { aging_data: [GROUP] } } }
    })

    await page.goto('/reports/aging')

    await expect(page.getByTestId('aging-report-results')).toContainText('BK-001')
    await expect(page.getByTestId('aging-report-results')).toContainText('Jane Doe')
    expect(requestedUrl).toContain('start=30')
    expect(requestedUrl).toContain('end=90')
  })

  test('shows the server error message when the report request fails', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['reports/aging.view'] } })
    await mockAgingReport(page, { status: 500, body: { message: 'Failed to load report.' } })

    await page.goto('/reports/aging')

    await expect(page.getByTestId('aging-report-error')).toHaveText('Failed to load report.')
  })

  test('submitting with edited Aging Of / Days values re-fetches with the new range', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['reports/aging.view'] } })
    await mockAgingReport(page, { body: { data: { aging_data: [] } } })

    await page.goto('/reports/aging')
    await expect(page.getByTestId('aging-report-results')).toBeVisible()

    await page.getByTestId('aging-report-aging_from').fill('15')
    await page.getByTestId('aging-report-aging_to').fill('45')

    let requestedUrl = ''
    await mockAgingReport(page, (req) => {
      requestedUrl = req.url()
      return { body: { data: { aging_data: [GROUP] } } }
    })
    await page.getByTestId('aging-report-submit').click()

    await expect(page.getByTestId('aging-report-results')).toContainText('BK-001')
    expect(requestedUrl).toContain('start=15')
    expect(requestedUrl).toContain('end=45')
  })

  test('Clear resets the filters to 30/90 and hides the results', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['reports/aging.view'] } })
    await mockAgingReport(page, { body: { data: { aging_data: [GROUP] } } })

    await page.goto('/reports/aging')
    await expect(page.getByTestId('aging-report-results')).toBeVisible()

    await page.getByTestId('aging-report-aging_from').fill('15')
    await page.getByTestId('aging-report-clear').click()

    await expect(page.getByTestId('aging-report-results')).toHaveCount(0)
    await expect(page.getByTestId('aging-report-aging_from')).toHaveValue('30')
    await expect(page.getByTestId('aging-report-aging_to')).toHaveValue('90')
  })

  test('Export downloads a file named aging-report-<from>-<to>.xlsx', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['reports/aging.view'] } })
    await mockAgingReport(page, { body: { data: { aging_data: [GROUP] } } })
    await mockAgingReportDownload(page, { body: { url: `${baseURL}/aging.xlsx` } })

    await page.goto('/reports/aging')
    await expect(page.getByTestId('aging-report-results')).toContainText('BK-001')

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('aging-report-export').click(),
    ])

    expect(download.suggestedFilename()).toBe('aging-report-30-90.xlsx')
  })

  test('shows an export error and does not download when no file URL is returned', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['reports/aging.view'] } })
    await mockAgingReport(page, { body: { data: { aging_data: [GROUP] } } })
    await mockAgingReportDownload(page, { body: {} })

    await page.goto('/reports/aging')
    await expect(page.getByTestId('aging-report-results')).toContainText('BK-001')

    await page.getByTestId('aging-report-export').click()

    await expect(page.getByTestId('aging-report-error')).toHaveText('Export failed: no file URL returned.')
  })
})
