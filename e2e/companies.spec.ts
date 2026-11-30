import { test, expect } from '@playwright/test'
import { mockJson, loginAs } from './utils'

const COMPANY_A = { id: 1, title: 'Acme Corporation', status: true, created_at: '2026-01-01' }
const COMPANY_B = { id: 2, title: 'Globex Inc', status: false, created_at: '2026-02-01' }

async function mockCompaniesList(page: import('@playwright/test').Page, body: Record<string, unknown>) {
  // The list request always carries a query string (page/per_page/sort_by/sort_dir/...), so a
  // plain mockJson('/api/companies', ...) suffix match would never hit it — match with a
  // trailing wildcard instead.
  await page.route('**/api/companies?**', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify(body),
  }))
}

test.describe('Company management — list', () => {
  test('loads the list and shows stats for an authorized user', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['companies.view', 'companies.create', 'companies.edit', 'companies.delete'] } })
    await mockCompaniesList(page, { data: [COMPANY_A, COMPANY_B], total: 2, last_page: 1, total_active: 1, total_inactive: 1 })

    await page.goto('/companies')

    await expect(page.getByTestId('companies-row-1')).toBeVisible()
    await expect(page.getByTestId('companies-row-2')).toBeVisible()
    await expect(page.getByTestId('companies-add')).toBeVisible()
  })

  test('hides the Add Company button for a user without companies.create permission', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['companies.view', 'companies.edit', 'companies.delete'] } })
    await mockCompaniesList(page, { data: [COMPANY_A], total: 1, last_page: 1, total_active: 1, total_inactive: 0 })

    await page.goto('/companies')

    await expect(page.getByTestId('companies-row-1')).toBeVisible()
    await expect(page.getByTestId('companies-add')).toHaveCount(0)
  })

  test('hides the row action menu for a user without edit or delete permission', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['companies.view'] } })
    await mockCompaniesList(page, { data: [COMPANY_A], total: 1, last_page: 1, total_active: 1, total_inactive: 0 })

    await page.goto('/companies')

    await expect(page.getByTestId('companies-row-1')).toBeVisible()
    await expect(page.getByTestId('companies-row-1-menu')).toHaveCount(0)
  })

  test('filters the list by status', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['companies.view'] } })
    await mockCompaniesList(page, { data: [COMPANY_A, COMPANY_B], total: 2, last_page: 1, total_active: 1, total_inactive: 1 })
    await page.goto('/companies')
    await expect(page.getByTestId('companies-row-2')).toBeVisible()

    let requestedUrl = ''
    await page.route('**/api/companies?**', async (route) => {
      requestedUrl = route.request().url()
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ data: [COMPANY_A], total: 1, last_page: 1, total_active: 1, total_inactive: 0 }),
      })
    })
    await page.getByTestId('companies-filter-active').click()

    await expect(page.getByTestId('companies-row-2')).toHaveCount(0)
    await expect(page.getByTestId('companies-row-1')).toBeVisible()
    expect(requestedUrl).toContain('status=1')
  })

  test('searches the list', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['companies.view'] } })
    await mockCompaniesList(page, { data: [COMPANY_A, COMPANY_B], total: 2, last_page: 1, total_active: 1, total_inactive: 1 })
    await page.goto('/companies')
    await expect(page.getByTestId('companies-row-2')).toBeVisible()

    let requestedUrl = ''
    await page.route('**/api/companies?**', async (route) => {
      requestedUrl = route.request().url()
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ data: [COMPANY_A], total: 1, last_page: 1, total_active: 1, total_inactive: 0 }),
      })
    })
    await page.getByTestId('companies-search').fill('Acme')

    await expect(page.getByTestId('companies-row-2')).toHaveCount(0, { timeout: 2000 })
    expect(requestedUrl).toContain('search=Acme')
  })

  test('removes a company after confirming the delete dialog', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['companies.view', 'companies.delete'] } })
    await mockCompaniesList(page, { data: [COMPANY_A], total: 1, last_page: 1, total_active: 1, total_inactive: 0 })
    await page.goto('/companies')
    await expect(page.getByTestId('companies-row-1')).toBeVisible()

    await page.getByTestId('companies-row-1-menu').click()
    await page.getByTestId('companies-row-1-delete').click()
    await expect(page.getByText('Remove Company')).toBeVisible()
    await expect(page.getByText(/Are you sure you want to remove/)).toContainText('Acme Corporation')

    let deleteMethod = ''
    await mockJson(page, '/api/companies/1', (req) => { deleteMethod = req.method(); return { status: 200 } })
    await mockCompaniesList(page, { data: [], total: 0, last_page: 1, total_active: 0, total_inactive: 0 })

    await page.getByTestId('companies-delete-confirm').click()

    await expect(page.getByText('Remove Company')).toHaveCount(0)
    expect(deleteMethod).toBe('DELETE')
  })

  test('cancelling the delete dialog leaves the company in place', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['companies.view', 'companies.delete'] } })
    await mockCompaniesList(page, { data: [COMPANY_A], total: 1, last_page: 1, total_active: 1, total_inactive: 0 })
    await page.goto('/companies')
    await expect(page.getByTestId('companies-row-1')).toBeVisible()

    await page.getByTestId('companies-row-1-menu').click()
    await page.getByTestId('companies-row-1-delete').click()
    await page.getByTestId('companies-delete-cancel').click()

    await expect(page.getByText('Remove Company')).toHaveCount(0)
    await expect(page.getByTestId('companies-row-1')).toBeVisible()
  })

  test('shows a delete error and keeps the dialog open on failure', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['companies.view', 'companies.delete'] } })
    await mockCompaniesList(page, { data: [COMPANY_A], total: 1, last_page: 1, total_active: 1, total_inactive: 0 })
    await page.goto('/companies')
    await expect(page.getByTestId('companies-row-1')).toBeVisible()

    await page.getByTestId('companies-row-1-menu').click()
    await page.getByTestId('companies-row-1-delete').click()

    await mockJson(page, '/api/companies/1', { status: 422, body: { message: 'Company is in use.' } })
    await page.getByTestId('companies-delete-confirm').click()

    await expect(page.getByTestId('companies-delete-error')).toHaveText('Company is in use.')
    await expect(page.getByText('Remove Company')).toBeVisible()
  })
})

test.describe('Company management — add', () => {
  test('shows a 403 panel instead of the form when lacking companies.create permission', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['companies.view'] } })

    await page.goto('/companies/add')

    await expect(page.getByText('Access Denied')).toBeVisible()
    await expect(page.getByTestId('company-title')).toHaveCount(0)
  })

  test('requires a company name before submitting', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['companies.view', 'companies.create'] } })
    let createCalled = false
    await page.route('**/api/companies', (route) => {
      if (route.request().method() === 'POST') createCalled = true
      return route.continue()
    })

    await page.goto('/companies/add')
    await page.getByTestId('company-submit').click()

    expect(createCalled).toBe(false)
    await expect(page).toHaveURL(/\/companies\/add\/?$/)
  })

  test('creates a company and returns to the list on success', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['companies.view', 'companies.create'] } })
    await mockJson(page, '/api/companies', {
      body: { company: { id: 5, title: 'New Co', status: true } },
    })
    await mockCompaniesList(page, { data: [], total: 0, last_page: 1, total_active: 0, total_inactive: 0 })

    await page.goto('/companies/add')
    await page.getByTestId('company-title').fill('New Co')
    await page.getByTestId('company-submit').click()

    await page.waitForURL(/\/companies\/?$/)
  })

  test('defaults a new company to Active status', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['companies.view', 'companies.create'] } })
    let requestBody: Record<string, unknown> | undefined
    await mockJson(page, '/api/companies', (req) => {
      requestBody = req.postDataJSON()
      return { body: { company: { id: 5, title: 'New Co', status: true } } }
    })
    await mockCompaniesList(page, { data: [], total: 0, last_page: 1, total_active: 0, total_inactive: 0 })

    await page.goto('/companies/add')
    await page.getByTestId('company-title').fill('New Co')
    await page.getByTestId('company-submit').click()

    await page.waitForURL(/\/companies\/?$/)
    expect(requestBody).toEqual({ title: 'New Co', status: true })
  })

  test('can set a new company to Inactive before creating it', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['companies.view', 'companies.create'] } })
    let requestBody: Record<string, unknown> | undefined
    await mockJson(page, '/api/companies', (req) => {
      requestBody = req.postDataJSON()
      return { body: { company: { id: 5, title: 'New Co', status: false } } }
    })
    await mockCompaniesList(page, { data: [], total: 0, last_page: 1, total_active: 0, total_inactive: 0 })

    await page.goto('/companies/add')
    await page.getByTestId('company-title').fill('New Co')
    await page.getByTestId('company-status-inactive').click()
    await page.getByTestId('company-submit').click()

    await page.waitForURL(/\/companies\/?$/)
    expect(requestBody).toEqual({ title: 'New Co', status: false })
  })

  test('shows the server error message when creation fails', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['companies.view', 'companies.create'] } })
    await mockJson(page, '/api/companies', { status: 422, body: { message: 'A company with this name already exists.' } })

    await page.goto('/companies/add')
    await page.getByTestId('company-title').fill('Duplicate Co')
    await page.getByTestId('company-submit').click()

    await expect(page.getByTestId('company-error')).toHaveText('A company with this name already exists.')
    await expect(page).toHaveURL(/\/companies\/add\/?$/)
  })
})

test.describe('Company management — edit', () => {
  test('prefills the form from the existing company', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['companies.view', 'companies.edit'] } })
    await mockJson(page, '/api/companies/2', { body: { company: COMPANY_B } })

    await page.goto('/companies/edit?id=2')

    await expect(page.getByTestId('company-title')).toHaveValue('Globex Inc')
    await expect(page.getByTestId('company-status-inactive')).toBeVisible()
    await expect(page.getByTestId('company-submit')).toHaveText('Save Changes')
  })

  test('updates a company and returns to the list on success', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['companies.view', 'companies.edit'] } })
    await mockJson(page, '/api/companies/1', (req) => {
      if (req.method() === 'PUT') return { body: { company: { ...COMPANY_A, title: 'Acme Renamed' } } }
      return { body: { company: COMPANY_A } }
    })

    await page.goto('/companies/edit?id=1')
    await expect(page.getByTestId('company-title')).toHaveValue('Acme Corporation')
    await page.getByTestId('company-title').fill('Acme Renamed')
    await page.getByTestId('company-submit').click()

    await page.waitForURL(/\/companies\/?$/)
  })

  test('shows a 403 panel instead of the form when lacking companies.edit permission', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['companies.view'] } })
    await mockJson(page, '/api/companies/2', { body: { company: COMPANY_B } })

    await page.goto('/companies/edit?id=2')

    await expect(page.getByText('Access Denied')).toBeVisible()
  })

  test('shows a fetch error with a working Retry button when loading the company fails', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['companies.view', 'companies.edit'] } })
    let attempt = 0
    await mockJson(page, '/api/companies/1', () => {
      attempt += 1
      if (attempt === 1) return { status: 500, body: { message: 'Failed to load company.' } }
      return { body: { company: COMPANY_A } }
    })

    await page.goto('/companies/edit?id=1')

    await expect(page.getByText('Failed to load company.')).toBeVisible()
    await page.getByText('Retry').click()

    await expect(page.getByTestId('company-title')).toHaveValue('Acme Corporation')
  })
})
