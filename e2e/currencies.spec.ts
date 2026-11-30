import { test, expect } from '@playwright/test'
import { mockJson, loginAs } from './utils'

const CURRENCY_A = { id: 1, name: 'US Dollar', currency_code: 'USD', rate: 1, created_at: '2026-01-01' }
const CURRENCY_B = { id: 2, name: 'Euro', currency_code: 'EUR', rate: 0.92, created_at: '2026-02-01' }

async function mockCurrenciesList(page: import('@playwright/test').Page, body: Record<string, unknown>) {
  // The list request always carries a query string (page/per_page/sort_by/sort_dir/...), so a
  // plain mockJson('/api/currencies', ...) suffix match would never hit it — match with a
  // trailing wildcard instead.
  await page.route('**/api/currencies?**', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify(body),
  }))
}

test.describe('Currency management — list', () => {
  test('loads the list for an authorized user', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['currencies.view', 'currencies.create', 'currencies.edit', 'currencies.delete'] } })
    await mockCurrenciesList(page, { currencies: [CURRENCY_A, CURRENCY_B], meta: { total: 2, last_page: 1 } })

    await page.goto('/currencies')

    await expect(page.getByTestId('currencies-row-1')).toBeVisible()
    await expect(page.getByTestId('currencies-row-2')).toBeVisible()
    await expect(page.getByTestId('currencies-add')).toBeVisible()
  })

  test('hides the Add Currency button for a user without currencies.create permission', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['currencies.view', 'currencies.edit', 'currencies.delete'] } })
    await mockCurrenciesList(page, { currencies: [CURRENCY_A], meta: { total: 1, last_page: 1 } })

    await page.goto('/currencies')

    await expect(page.getByTestId('currencies-row-1')).toBeVisible()
    await expect(page.getByTestId('currencies-add')).toHaveCount(0)
  })

  test('hides the row action menu for a user without edit or delete permission', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['currencies.view'] } })
    await mockCurrenciesList(page, { currencies: [CURRENCY_A], meta: { total: 1, last_page: 1 } })

    await page.goto('/currencies')

    await expect(page.getByTestId('currencies-row-1')).toBeVisible()
    await expect(page.getByTestId('currencies-row-1-menu')).toHaveCount(0)
  })

  test('searches the list', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['currencies.view'] } })
    await mockCurrenciesList(page, { currencies: [CURRENCY_A, CURRENCY_B], meta: { total: 2, last_page: 1 } })
    await page.goto('/currencies')
    await expect(page.getByTestId('currencies-row-2')).toBeVisible()

    let requestedUrl = ''
    await page.route('**/api/currencies?**', async (route) => {
      requestedUrl = route.request().url()
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ currencies: [CURRENCY_A], meta: { total: 1, last_page: 1 } }),
      })
    })
    await page.getByTestId('currencies-search').fill('Dollar')

    await expect(page.getByTestId('currencies-row-2')).toHaveCount(0, { timeout: 2000 })
    expect(requestedUrl).toContain('search=Dollar')
  })

  test('removes a currency after confirming the delete dialog', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['currencies.view', 'currencies.delete'] } })
    await mockCurrenciesList(page, { currencies: [CURRENCY_A], meta: { total: 1, last_page: 1 } })
    await page.goto('/currencies')
    await expect(page.getByTestId('currencies-row-1')).toBeVisible()

    await page.getByTestId('currencies-row-1-menu').click()
    await page.getByTestId('currencies-row-1-delete').click()
    await expect(page.getByText('Remove Currency')).toBeVisible()
    await expect(page.getByText(/Are you sure you want to remove/)).toContainText('US Dollar')

    let deleteMethod = ''
    await mockJson(page, '/api/currencies/1', (req) => { deleteMethod = req.method(); return { status: 200 } })
    await mockCurrenciesList(page, { currencies: [], meta: { total: 0, last_page: 1 } })

    await page.getByTestId('currencies-delete-confirm').click()

    await expect(page.getByText('Remove Currency')).toHaveCount(0)
    expect(deleteMethod).toBe('DELETE')
  })

  test('cancelling the delete dialog leaves the currency in place', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['currencies.view', 'currencies.delete'] } })
    await mockCurrenciesList(page, { currencies: [CURRENCY_A], meta: { total: 1, last_page: 1 } })
    await page.goto('/currencies')
    await expect(page.getByTestId('currencies-row-1')).toBeVisible()

    await page.getByTestId('currencies-row-1-menu').click()
    await page.getByTestId('currencies-row-1-delete').click()
    await page.getByTestId('currencies-delete-cancel').click()

    await expect(page.getByText('Remove Currency')).toHaveCount(0)
    await expect(page.getByTestId('currencies-row-1')).toBeVisible()
  })

  test('shows a delete error and keeps the dialog open on failure', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['currencies.view', 'currencies.delete'] } })
    await mockCurrenciesList(page, { currencies: [CURRENCY_A], meta: { total: 1, last_page: 1 } })
    await page.goto('/currencies')
    await expect(page.getByTestId('currencies-row-1')).toBeVisible()

    await page.getByTestId('currencies-row-1-menu').click()
    await page.getByTestId('currencies-row-1-delete').click()

    await mockJson(page, '/api/currencies/1', { status: 422, body: { message: 'Currency is in use.' } })
    await page.getByTestId('currencies-delete-confirm').click()

    await expect(page.getByTestId('currencies-delete-error')).toHaveText('Currency is in use.')
    await expect(page.getByText('Remove Currency')).toBeVisible()
  })
})

test.describe('Currency management — add', () => {
  test('shows a 403 panel instead of the form when lacking currencies.create permission', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['currencies.view'] } })

    await page.goto('/currencies/add')

    await expect(page.getByText('Access Denied')).toBeVisible()
    await expect(page.getByTestId('currency-name')).toHaveCount(0)
  })

  test('rejects a zero exchange rate without calling the create endpoint', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['currencies.view', 'currencies.create'] } })
    let createCalled = false
    await page.route('**/api/currencies', (route) => {
      if (route.request().method() === 'POST') createCalled = true
      return route.continue()
    })

    await page.goto('/currencies/add')
    await page.getByTestId('currency-name').fill('Freedonian Franc')
    await page.getByTestId('currency-currency_code').fill('FRF')
    await page.getByTestId('currency-rate').fill('0')
    await page.getByTestId('currency-submit').click()

    await expect(page.getByTestId('currency-error')).toHaveText('Exchange rate must be a positive number.')
    expect(createCalled).toBe(false)
  })

  test('uppercases the currency code as it is typed', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['currencies.view', 'currencies.create'] } })

    await page.goto('/currencies/add')
    await page.getByTestId('currency-currency_code').fill('eur')

    await expect(page.getByTestId('currency-currency_code')).toHaveValue('EUR')
  })

  test('creates a currency and returns to the list on success', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['currencies.view', 'currencies.create'] } })
    await mockJson(page, '/api/currencies', {
      body: { currency: { id: 5, name: 'Euro', currency_code: 'EUR', rate: 0.92 } },
    })
    await mockCurrenciesList(page, { currencies: [], meta: { total: 0, last_page: 1 } })

    await page.goto('/currencies/add')
    await page.getByTestId('currency-name').fill('Euro')
    await page.getByTestId('currency-currency_code').fill('EUR')
    await page.getByTestId('currency-rate').fill('0.92')
    await page.getByTestId('currency-submit').click()

    await page.waitForURL(/\/currencies\/?$/)
  })

  test('shows the server error message when creation fails', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['currencies.view', 'currencies.create'] } })
    await mockJson(page, '/api/currencies', { status: 422, body: { message: 'A currency with this code already exists.' } })

    await page.goto('/currencies/add')
    await page.getByTestId('currency-name').fill('Euro')
    await page.getByTestId('currency-currency_code').fill('EUR')
    await page.getByTestId('currency-rate').fill('0.92')
    await page.getByTestId('currency-submit').click()

    await expect(page.getByTestId('currency-error')).toHaveText('A currency with this code already exists.')
    await expect(page).toHaveURL(/\/currencies\/add\/?$/)
  })
})

test.describe('Currency management — edit', () => {
  test('prefills the form from the existing currency', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['currencies.view', 'currencies.edit'] } })
    await mockJson(page, '/api/currencies/2', { body: { currency: CURRENCY_B } })

    await page.goto('/currencies/edit?id=2')

    await expect(page.getByTestId('currency-name')).toHaveValue('Euro')
    await expect(page.getByTestId('currency-currency_code')).toHaveValue('EUR')
    await expect(page.getByTestId('currency-rate')).toHaveValue('0.92')
    await expect(page.getByTestId('currency-submit')).toHaveText('Save Changes')
  })

  test('prefills the name from a legacy currency_name field', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['currencies.view', 'currencies.edit'] } })
    await mockJson(page, '/api/currencies/9', { body: { currency: { id: 9, currency_name: 'Japanese Yen', currency_code: 'JPY', rate: 150 } } })

    await page.goto('/currencies/edit?id=9')

    await expect(page.getByTestId('currency-name')).toHaveValue('Japanese Yen')
  })

  test('updates a currency and returns to the list on success', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['currencies.view', 'currencies.edit'] } })
    await mockJson(page, '/api/currencies/1', (req) => {
      if (req.method() === 'PUT') return { body: { currency: { ...CURRENCY_A, rate: 1.02 } } }
      return { body: { currency: CURRENCY_A } }
    })

    await page.goto('/currencies/edit?id=1')
    await expect(page.getByTestId('currency-name')).toHaveValue('US Dollar')
    await page.getByTestId('currency-rate').fill('1.02')
    await page.getByTestId('currency-submit').click()

    await page.waitForURL(/\/currencies\/?$/)
  })

  test('shows a 403 panel instead of the form when lacking currencies.edit permission', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['currencies.view'] } })
    await mockJson(page, '/api/currencies/2', { body: { currency: CURRENCY_B } })

    await page.goto('/currencies/edit?id=2')

    await expect(page.getByText('Access Denied')).toBeVisible()
  })

  test('shows a fetch error with a working Retry button when loading the currency fails', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['currencies.view', 'currencies.edit'] } })
    let attempt = 0
    await mockJson(page, '/api/currencies/1', () => {
      attempt += 1
      if (attempt === 1) return { status: 500, body: { message: 'Failed to load currency.' } }
      return { body: { currency: CURRENCY_A } }
    })

    await page.goto('/currencies/edit?id=1')

    await expect(page.getByText('Failed to load currency.')).toBeVisible()
    await page.getByText('Retry').click()

    await expect(page.getByTestId('currency-name')).toHaveValue('US Dollar')
  })
})
