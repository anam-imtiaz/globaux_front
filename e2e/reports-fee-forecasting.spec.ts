import { test, expect } from '@playwright/test'
import { loginAs } from './utils'

function makeMonths(fill: number) {
  const m: Record<string, number> = {}
  for (let i = 1; i <= 12; i++) m[String(i)] = fill
  return m
}

const ASSOCIATE = {
  name: 'Jane Doe',
  associate_total: 10000,
  '2026': {
    actual_recieved: makeMonths(500),
    project_fee_recieved: makeMonths(600),
    actual_recieved_total: 6000,
    project_fee_total: 7200,
  },
}

type JsonMock = { status?: number; body?: unknown }

async function mockFeeForecastingReport(page: import('@playwright/test').Page, response: JsonMock) {
  await page.route('**/api/fee-forecasting-report', (route) => route.fulfill({
    status: response.status ?? 200,
    contentType: 'application/json',
    body: JSON.stringify(response.body ?? {}),
  }))
}

test.describe('Fee Forecasting Report', () => {
  test('shows a 403 panel instead of the report when lacking reports/fee-forecasting.view permission', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: [] } })

    await page.goto('/reports/fee-forecasting')

    await expect(page.getByText('Access Denied')).toBeVisible()
    await expect(page.getByTestId('fee-forecasting-report-results')).toHaveCount(0)
  })

  test('auto-loads the report on page load with no filters to submit', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['reports/fee-forecasting.view'] } })
    await mockFeeForecastingReport(page, { body: { data: { forecasting_array: [ASSOCIATE], grand_total: 10000 } } })

    await page.goto('/reports/fee-forecasting')

    await expect(page.getByTestId('fee-forecasting-report-associate-0')).toContainText('Jane Doe')
    await expect(page.getByTestId('fee-forecasting-report-grand-total')).toContainText('$10,000.00')
  })

  test('has no submit, clear, or export controls', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['reports/fee-forecasting.view'] } })
    await mockFeeForecastingReport(page, { body: { data: { forecasting_array: [], grand_total: 0 } } })

    await page.goto('/reports/fee-forecasting')
    await expect(page.getByTestId('fee-forecasting-report-results')).toBeVisible()

    await expect(page.getByRole('button', { name: /submit/i })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /clear/i })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /export/i })).toHaveCount(0)
  })

  test('renders each year\'s Actual Received and Projected Fee rows with monthly and yearly totals', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['reports/fee-forecasting.view'] } })
    await mockFeeForecastingReport(page, { body: { data: { forecasting_array: [ASSOCIATE], grand_total: 10000 } } })

    await page.goto('/reports/fee-forecasting')

    const actual = page.getByTestId('fee-forecasting-report-actual-0-2026')
    await expect(actual).toContainText('Actual Received')
    await expect(actual).toContainText('$500.00')
    await expect(actual).toContainText('$6,000.00')

    const project = page.getByTestId('fee-forecasting-report-project-0-2026')
    await expect(project).toContainText('Projected Fee')
    await expect(project).toContainText('$600.00')
    await expect(project).toContainText('$7,200.00')
  })

  test('shows "No records found." for an empty forecasting_array', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['reports/fee-forecasting.view'] } })
    await mockFeeForecastingReport(page, { body: { data: { forecasting_array: [], grand_total: 0 } } })

    await page.goto('/reports/fee-forecasting')

    await expect(page.getByText('No records found.')).toBeVisible()
    await expect(page.getByTestId('fee-forecasting-report-count')).toHaveText('0 associates')
  })

  test('shows the server error message when the report request fails', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['reports/fee-forecasting.view'] } })
    await mockFeeForecastingReport(page, { status: 500, body: { message: 'Failed to load report.' } })

    await page.goto('/reports/fee-forecasting')

    await expect(page.getByTestId('fee-forecasting-report-error')).toHaveText('Failed to load report.')
    // The error banner and the table's own empty state render at the same time — results
    // are never hidden on a failed fetch.
    await expect(page.getByText('No records found.')).toBeVisible()
  })
})
