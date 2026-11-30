import { test, expect } from '@playwright/test'
import { mockJson, loginAs } from './utils'

const COUNTRY_A = { id: 1, country_name: 'Canada', iso_code: 'CA', created_at: '2026-01-01' }
const COUNTRY_B = { id: 2, country_name: 'United States', iso_code: 'US', created_at: '2026-02-01' }

async function mockCountriesList(page: import('@playwright/test').Page, body: Record<string, unknown>) {
  // The list request always carries a query string (page/per_page/sort_by/order_by/...), so a
  // plain mockJson('/api/countries', ...) suffix match would never hit it — match with a
  // trailing wildcard instead.
  await page.route('**/api/countries?**', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify(body),
  }))
}

test.describe('Country management — list', () => {
  test('loads the list for an authorized user', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['countries.view', 'countries.create', 'countries.edit', 'countries.delete'] } })
    await mockCountriesList(page, { data: [COUNTRY_A, COUNTRY_B], meta: { total: 2, last_page: 1 } })

    await page.goto('/countries')

    await expect(page.getByTestId('countries-row-1')).toBeVisible()
    await expect(page.getByTestId('countries-row-2')).toBeVisible()
    await expect(page.getByTestId('countries-add')).toBeVisible()
  })

  test('hides the Add Country button for a user without countries.create permission', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['countries.view', 'countries.edit', 'countries.delete'] } })
    await mockCountriesList(page, { data: [COUNTRY_A], meta: { total: 1, last_page: 1 } })

    await page.goto('/countries')

    await expect(page.getByTestId('countries-row-1')).toBeVisible()
    await expect(page.getByTestId('countries-add')).toHaveCount(0)
  })

  test('hides the row action menu for a user without edit or delete permission', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['countries.view'] } })
    await mockCountriesList(page, { data: [COUNTRY_A], meta: { total: 1, last_page: 1 } })

    await page.goto('/countries')

    await expect(page.getByTestId('countries-row-1')).toBeVisible()
    await expect(page.getByTestId('countries-row-1-menu')).toHaveCount(0)
  })

  test('searches the list', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['countries.view'] } })
    await mockCountriesList(page, { data: [COUNTRY_A, COUNTRY_B], meta: { total: 2, last_page: 1 } })
    await page.goto('/countries')
    await expect(page.getByTestId('countries-row-2')).toBeVisible()

    let requestedUrl = ''
    await page.route('**/api/countries?**', async (route) => {
      requestedUrl = route.request().url()
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ data: [COUNTRY_A], meta: { total: 1, last_page: 1 } }),
      })
    })
    await page.getByTestId('countries-search').fill('Canada')

    await expect(page.getByTestId('countries-row-2')).toHaveCount(0, { timeout: 2000 })
    expect(requestedUrl).toContain('search=Canada')
  })

  test('removes a country after confirming the delete dialog', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['countries.view', 'countries.delete'] } })
    await mockCountriesList(page, { data: [COUNTRY_A], meta: { total: 1, last_page: 1 } })
    await page.goto('/countries')
    await expect(page.getByTestId('countries-row-1')).toBeVisible()

    await page.getByTestId('countries-row-1-menu').click()
    await page.getByTestId('countries-row-1-delete').click()
    await expect(page.getByText('Remove Country')).toBeVisible()
    await expect(page.getByText(/Are you sure you want to remove/)).toContainText('Canada')

    let deleteMethod = ''
    await mockJson(page, '/api/countries/1', (req) => { deleteMethod = req.method(); return { status: 200 } })
    await mockCountriesList(page, { data: [], meta: { total: 0, last_page: 1 } })

    await page.getByTestId('countries-delete-confirm').click()

    await expect(page.getByText('Remove Country')).toHaveCount(0)
    expect(deleteMethod).toBe('DELETE')
  })

  test('cancelling the delete dialog leaves the country in place', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['countries.view', 'countries.delete'] } })
    await mockCountriesList(page, { data: [COUNTRY_A], meta: { total: 1, last_page: 1 } })
    await page.goto('/countries')
    await expect(page.getByTestId('countries-row-1')).toBeVisible()

    await page.getByTestId('countries-row-1-menu').click()
    await page.getByTestId('countries-row-1-delete').click()
    await page.getByTestId('countries-delete-cancel').click()

    await expect(page.getByText('Remove Country')).toHaveCount(0)
    await expect(page.getByTestId('countries-row-1')).toBeVisible()
  })

  test('shows a delete error and keeps the dialog open on failure', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['countries.view', 'countries.delete'] } })
    await mockCountriesList(page, { data: [COUNTRY_A], meta: { total: 1, last_page: 1 } })
    await page.goto('/countries')
    await expect(page.getByTestId('countries-row-1')).toBeVisible()

    await page.getByTestId('countries-row-1-menu').click()
    await page.getByTestId('countries-row-1-delete').click()

    await mockJson(page, '/api/countries/1', { status: 422, body: { message: 'Country is referenced by existing records.' } })
    await page.getByTestId('countries-delete-confirm').click()

    await expect(page.getByTestId('countries-delete-error')).toHaveText('Country is referenced by existing records.')
    await expect(page.getByText('Remove Country')).toBeVisible()
  })
})

test.describe('Country management — add', () => {
  test('shows a 403 panel instead of the form when lacking countries.create permission', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['countries.view'] } })

    await page.goto('/countries/add')

    await expect(page.getByText('Access Denied')).toBeVisible()
    await expect(page.getByTestId('country-country_name')).toHaveCount(0)
  })

  test('rejects a too-short ISO code without calling the create endpoint', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['countries.view', 'countries.create'] } })
    let createCalled = false
    await page.route('**/api/countries', (route) => {
      if (route.request().method() === 'POST') createCalled = true
      return route.continue()
    })

    await page.goto('/countries/add')
    await page.getByTestId('country-country_name').fill('Freedonia')
    await page.getByTestId('country-iso_code').fill('F')
    await page.getByTestId('country-submit').click()

    await expect(page.getByTestId('country-error')).toHaveText('ISO code must be 2 or 3 letters (e.g. US or USA).')
    expect(createCalled).toBe(false)
  })

  test('uppercases the ISO code as it is typed', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['countries.view', 'countries.create'] } })

    await page.goto('/countries/add')
    await page.getByTestId('country-iso_code').fill('fr')

    await expect(page.getByTestId('country-iso_code')).toHaveValue('FR')
  })

  test('creates a country and returns to the list on success', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['countries.view', 'countries.create'] } })
    await mockJson(page, '/api/countries', {
      body: { country: { id: 5, country_name: 'Freedonia', iso_code: 'FR' } },
    })
    await mockCountriesList(page, { data: [], meta: { total: 0, last_page: 1 } })

    await page.goto('/countries/add')
    await page.getByTestId('country-country_name').fill('Freedonia')
    await page.getByTestId('country-iso_code').fill('FR')
    await page.getByTestId('country-submit').click()

    await page.waitForURL(/\/countries\/?$/)
  })

  test('shows the server error message when creation fails', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['countries.view', 'countries.create'] } })
    await mockJson(page, '/api/countries', { status: 422, body: { message: 'A country with this ISO code already exists.' } })

    await page.goto('/countries/add')
    await page.getByTestId('country-country_name').fill('Freedonia')
    await page.getByTestId('country-iso_code').fill('FR')
    await page.getByTestId('country-submit').click()

    await expect(page.getByTestId('country-error')).toHaveText('A country with this ISO code already exists.')
    await expect(page).toHaveURL(/\/countries\/add\/?$/)
  })
})

test.describe('Country management — edit', () => {
  test('prefills the form from the existing country', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['countries.view', 'countries.edit'] } })
    await mockJson(page, '/api/countries/2', { body: { country: COUNTRY_B } })

    await page.goto('/countries/edit?id=2')

    await expect(page.getByTestId('country-country_name')).toHaveValue('United States')
    await expect(page.getByTestId('country-iso_code')).toHaveValue('US')
    await expect(page.getByTestId('country-submit')).toHaveText('Save Changes')
  })

  test('updates a country and returns to the list on success', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['countries.view', 'countries.edit'] } })
    await mockJson(page, '/api/countries/1', (req) => {
      if (req.method() === 'PUT') return { body: { country: { ...COUNTRY_A, country_name: 'Canada Renamed' } } }
      return { body: { country: COUNTRY_A } }
    })

    await page.goto('/countries/edit?id=1')
    await expect(page.getByTestId('country-country_name')).toHaveValue('Canada')
    await page.getByTestId('country-country_name').fill('Canada Renamed')
    await page.getByTestId('country-submit').click()

    await page.waitForURL(/\/countries\/?$/)
  })

  test('shows a 403 panel instead of the form when lacking countries.edit permission', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['countries.view'] } })
    await mockJson(page, '/api/countries/2', { body: { country: COUNTRY_B } })

    await page.goto('/countries/edit?id=2')

    await expect(page.getByText('Access Denied')).toBeVisible()
  })

  test('shows a fetch error with a working Retry button when loading the country fails', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['countries.view', 'countries.edit'] } })
    let attempt = 0
    await mockJson(page, '/api/countries/1', () => {
      attempt += 1
      if (attempt === 1) return { status: 500, body: { message: 'Failed to load country.' } }
      return { body: { country: COUNTRY_A } }
    })

    await page.goto('/countries/edit?id=1')

    await expect(page.getByText('Failed to load country.')).toBeVisible()
    await page.getByText('Retry').click()

    await expect(page.getByTestId('country-country_name')).toHaveValue('Canada')
  })
})
