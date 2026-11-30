import { test, expect } from '@playwright/test'
import { loginAs } from './utils'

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

type JsonMock = { status?: number; body?: unknown }

// The report request always carries a query string (criteria/date_from/date_to/report_type/...),
// so a plain mockJson('/api/city-report', ...) suffix match would never hit it — match with a
// trailing wildcard instead, mirroring the pattern used by the other report specs.
async function mockCityReport(
  page: import('@playwright/test').Page,
  response: JsonMock | ((request: import('@playwright/test').Request) => JsonMock),
) {
  await page.route('**/api/city-report?**', (route) => {
    const resolved = typeof response === 'function' ? response(route.request()) : response
    return route.fulfill({
      status: resolved.status ?? 200,
      contentType: 'application/json',
      body: JSON.stringify(resolved.body ?? {}),
    })
  })
}

async function mockCityReportDownload(page: import('@playwright/test').Page, response: JsonMock) {
  await page.route('**/api/city-report/download?**', (route) => route.fulfill({
    status: response.status ?? 200,
    contentType: 'application/json',
    body: JSON.stringify(response.body ?? {}),
  }))
}

async function mockMeta(page: import('@playwright/test').Page) {
  await page.route('**/api/brand-properties/cities', (route) => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ cities: [{ id: 1, city: 'Dubai' }, { id: 2, city: 'Riyadh' }] }),
  }))
  await page.route('**/api/states', (route) => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ states: [{ id: 1, state: 'Texas', code: 'TX' }] }),
  }))
}

test.describe('City-State Report', () => {
  test('shows a 403 panel instead of the report when lacking reports/city-state.view permission', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: [] } })

    await page.goto('/reports/city-state')

    await expect(page.getByText('Access Denied')).toBeVisible()
    await expect(page.getByTestId('city-state-report-submit')).toHaveCount(0)
  })

  test('auto-loads the report on page load with the default Booking Date / City criteria', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['reports/city-state.view'] } })
    await mockMeta(page)
    let requestedUrl = ''
    await mockCityReport(page, (req) => {
      requestedUrl = req.url()
      return { body: { data: { city_data: [GROUP] } } }
    })

    await page.goto('/reports/city-state')

    await expect(page.getByTestId('city-state-report-results')).toContainText('BK-001')
    await expect(page.getByTestId('city-state-report-results')).toContainText('Dubai')
    expect(requestedUrl).toContain('criteria=created_at')
    expect(requestedUrl).toContain('report_type=city')
  })

  test('the City dropdown is populated from the cities metadata endpoint', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['reports/city-state.view'] } })
    await mockMeta(page)
    await mockCityReport(page, { body: { data: { city_data: [] } } })

    await page.goto('/reports/city-state')

    // The select is visible immediately with just its "All Cities" default —
    // options are added once fetchMeta() resolves, so assert on the option
    // text itself (auto-retrying) rather than reading it once after toBeVisible().
    await expect(page.getByTestId('city-state-report-city').locator('option')).toHaveText(['All Cities', 'Dubai', 'Riyadh'])
  })

  test('shows the server error message when the report request fails', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['reports/city-state.view'] } })
    await mockMeta(page)
    await mockCityReport(page, { status: 500, body: { message: 'Failed to load report.' } })

    await page.goto('/reports/city-state')

    await expect(page.getByTestId('city-state-report-error')).toHaveText('Failed to load report.')
  })

  test('switching Report Type to State swaps the City select for a State select', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['reports/city-state.view'] } })
    await mockMeta(page)
    await mockCityReport(page, { body: { data: { city_data: [] } } })

    await page.goto('/reports/city-state')
    await expect(page.getByTestId('city-state-report-city')).toBeVisible()

    await page.getByTestId('city-state-report-report_type-state').click()

    await expect(page.getByTestId('city-state-report-city')).toHaveCount(0)
    await expect(page.getByTestId('city-state-report-state').locator('option')).toHaveText(['All States', 'Texas'])
  })

  test('selecting a state and submitting sends the state code as the state param', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['reports/city-state.view'] } })
    await mockMeta(page)
    await mockCityReport(page, { body: { data: { city_data: [] } } })

    await page.goto('/reports/city-state')
    await expect(page.getByTestId('city-state-report-city')).toBeVisible()

    await page.getByTestId('city-state-report-report_type-state').click()
    await page.getByTestId('city-state-report-state').selectOption('TX')

    let requestedUrl = ''
    await mockCityReport(page, (req) => {
      requestedUrl = req.url()
      return { body: { data: { city_data: [] } } }
    })
    await page.getByTestId('city-state-report-submit').click()

    await expect.poll(() => requestedUrl).toContain('report_type=state')
    expect(requestedUrl).toContain('state=TX')
  })

  test('Clear resets the criteria and report type to Booking Date / City and hides the results', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['reports/city-state.view'] } })
    await mockMeta(page)
    await mockCityReport(page, { body: { data: { city_data: [GROUP] } } })

    await page.goto('/reports/city-state')
    await expect(page.getByTestId('city-state-report-results')).toBeVisible()

    await page.getByTestId('city-state-report-report_type-state').click()
    await page.getByTestId('city-state-report-clear').click()

    await expect(page.getByTestId('city-state-report-results')).toHaveCount(0)
    await expect(page.getByTestId('city-state-report-criteria-booking_date')).toBeChecked()
    await expect(page.getByTestId('city-state-report-report_type-city')).toBeChecked()
  })

  test('Export downloads a file using the filename from the returned URL', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['reports/city-state.view'] } })
    await mockMeta(page)
    await mockCityReport(page, { body: { data: { city_data: [GROUP] } } })
    await mockCityReportDownload(page, { body: { url: `${baseURL}/exports/custom-city-export.xlsx` } })

    await page.goto('/reports/city-state')
    await expect(page.getByTestId('city-state-report-results')).toContainText('BK-001')

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('city-state-report-export').click(),
    ])

    expect(download.suggestedFilename()).toBe('custom-city-export.xlsx')
  })

  test('shows an export error and does not download when no file URL is returned', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['reports/city-state.view'] } })
    await mockMeta(page)
    await mockCityReport(page, { body: { data: { city_data: [GROUP] } } })
    await mockCityReportDownload(page, { body: {} })

    await page.goto('/reports/city-state')
    await expect(page.getByTestId('city-state-report-results')).toContainText('BK-001')

    await page.getByTestId('city-state-report-export').click()

    await expect(page.getByTestId('city-state-report-error')).toHaveText('Export failed: no file URL returned.')
  })

  test('shows the server error message when export fails', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['reports/city-state.view'] } })
    await mockMeta(page)
    await mockCityReport(page, { body: { data: { city_data: [GROUP] } } })
    await mockCityReportDownload(page, { status: 500, body: { message: 'Export failed.' } })

    await page.goto('/reports/city-state')
    await expect(page.getByTestId('city-state-report-results')).toContainText('BK-001')

    await page.getByTestId('city-state-report-export').click()

    await expect(page.getByTestId('city-state-report-error')).toHaveText('Export failed.')
  })
})
