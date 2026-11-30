import { test, expect } from '@playwright/test'
import { mockJson, loginAs } from './utils'

const BRAND_A = { id: 1, name: 'Marriott International', title: 'Marriott International', parent_id: null, status: true, created_at: '2026-01-01' }
const BRAND_B = { id: 2, name: 'Sheraton', title: 'Sheraton', parent_id: 1, parent: { id: 1, title: 'Marriott International' }, status: false, created_at: '2026-02-01' }

async function mockBrandsList(page: import('@playwright/test').Page, body: Record<string, unknown>) {
  // The list request always carries a query string (page/per_page/sort_by/sort_dir/...), so a
  // plain mockJson('/api/brands', ...) suffix match would never hit it — match with a
  // trailing wildcard instead.
  await page.route('**/api/brands?**', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify(body),
  }))
}

test.describe('Brand management — list', () => {
  test('loads the list and shows stats for an authorized user', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['brands.view', 'brands.create', 'brands.edit', 'brands.delete'] } })
    await mockBrandsList(page, { data: [BRAND_A, BRAND_B], total: 2, last_page: 1, total_active: 1, total_inactive: 1 })

    await page.goto('/brands')

    await expect(page.getByTestId('brands-row-1')).toBeVisible()
    await expect(page.getByTestId('brands-row-2')).toBeVisible()
    await expect(page.getByTestId('brands-add')).toBeVisible()
  })

  test('hides the Add Brand button for a user without brands.create permission', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['brands.view', 'brands.edit', 'brands.delete'] } })
    await mockBrandsList(page, { data: [BRAND_A], total: 1, last_page: 1, total_active: 1, total_inactive: 0 })

    await page.goto('/brands')

    await expect(page.getByTestId('brands-row-1')).toBeVisible()
    await expect(page.getByTestId('brands-add')).toHaveCount(0)
  })

  test('hides the row action menu and export button for a user without edit/delete permission', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['brands.view'] } })
    await mockBrandsList(page, { data: [BRAND_A], total: 1, last_page: 1, total_active: 1, total_inactive: 0 })

    await page.goto('/brands')

    await expect(page.getByTestId('brands-row-1')).toBeVisible()
    await expect(page.getByTestId('brands-row-1-menu')).toHaveCount(0)
    await expect(page.getByTestId('brands-export')).toHaveCount(0)
  })

  test('filters the list by status', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['brands.view'] } })
    await mockBrandsList(page, { data: [BRAND_A, BRAND_B], total: 2, last_page: 1, total_active: 1, total_inactive: 1 })
    await page.goto('/brands')
    await expect(page.getByTestId('brands-row-2')).toBeVisible()

    let requestedUrl = ''
    await page.route('**/api/brands?**', async (route) => {
      requestedUrl = route.request().url()
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ data: [BRAND_A], total: 1, last_page: 1, total_active: 1, total_inactive: 0 }),
      })
    })
    await page.getByTestId('brands-filter-active').click()

    await expect(page.getByTestId('brands-row-2')).toHaveCount(0)
    await expect(page.getByTestId('brands-row-1')).toBeVisible()
    expect(requestedUrl).toContain('status=1')
  })

  test('removes a brand after confirming the delete dialog', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['brands.view', 'brands.delete'] } })
    await mockBrandsList(page, { data: [BRAND_A], total: 1, last_page: 1, total_active: 1, total_inactive: 0 })
    await page.goto('/brands')
    await expect(page.getByTestId('brands-row-1')).toBeVisible()

    await page.getByTestId('brands-row-1-menu').click()
    await page.getByTestId('brands-row-1-delete').click()
    await expect(page.getByText('Remove Brand')).toBeVisible()
    await expect(page.getByText(/Are you sure you want to remove/)).toContainText('Marriott International')

    let deleteMethod = ''
    await mockJson(page, '/api/brands/1', (req) => { deleteMethod = req.method(); return { status: 200 } })
    await mockBrandsList(page, { data: [], total: 0, last_page: 1, total_active: 0, total_inactive: 0 })

    await page.getByTestId('brands-delete-confirm').click()

    await expect(page.getByText('Remove Brand')).toHaveCount(0)
    expect(deleteMethod).toBe('DELETE')
  })

  test('cancelling the delete dialog leaves the brand in place', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['brands.view', 'brands.delete'] } })
    await mockBrandsList(page, { data: [BRAND_A], total: 1, last_page: 1, total_active: 1, total_inactive: 0 })
    await page.goto('/brands')
    await expect(page.getByTestId('brands-row-1')).toBeVisible()

    await page.getByTestId('brands-row-1-menu').click()
    await page.getByTestId('brands-row-1-delete').click()
    await page.getByTestId('brands-delete-cancel').click()

    await expect(page.getByText('Remove Brand')).toHaveCount(0)
    await expect(page.getByTestId('brands-row-1')).toBeVisible()
  })

  test('shows a delete error and keeps the dialog open on failure', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['brands.view', 'brands.delete'] } })
    await mockBrandsList(page, { data: [BRAND_A], total: 1, last_page: 1, total_active: 1, total_inactive: 0 })
    await page.goto('/brands')
    await expect(page.getByTestId('brands-row-1')).toBeVisible()

    await page.getByTestId('brands-row-1-menu').click()
    await page.getByTestId('brands-row-1-delete').click()

    await mockJson(page, '/api/brands/1', { status: 422, body: { message: 'Cannot remove a brand with sub-brands.' } })
    await page.getByTestId('brands-delete-confirm').click()

    await expect(page.getByTestId('brands-delete-error')).toHaveText('Cannot remove a brand with sub-brands.')
    await expect(page.getByText('Remove Brand')).toBeVisible()
  })
})

test.describe('Brand management — add', () => {
  test('shows a 403 panel instead of the form when lacking brands.create permission', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['brands.view'] } })

    await page.goto('/brands/add')

    await expect(page.getByText('Access Denied')).toBeVisible()
    await expect(page.getByTestId('brand-title')).toHaveCount(0)
  })

  test('populates the Parent Brand dropdown from the brands list', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['brands.view', 'brands.create'] } })
    await mockJson(page, '/api/brands', { body: { brands: [BRAND_A] } })

    await page.goto('/brands/add')

    await expect(page.getByTestId('brand-parent_id')).not.toBeDisabled()
    await expect(page.locator('option', { hasText: 'Marriott International' })).toHaveCount(1)
  })

  test('requires a title before submitting', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['brands.view', 'brands.create'] } })
    let createCalled = false
    await page.route('**/api/brands', (route) => {
      if (route.request().method() === 'POST') createCalled = true
      return route.continue()
    })

    await page.goto('/brands/add')
    await page.getByTestId('brand-submit').click()

    expect(createCalled).toBe(false)
    await expect(page).toHaveURL(/\/brands\/add\/?$/)
  })

  test('creates a brand and returns to the list on success', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['brands.view', 'brands.create'] } })
    let requestBody: Record<string, unknown> | undefined
    await mockJson(page, '/api/brands', (req) => {
      if (req.method() === 'POST') {
        requestBody = req.postDataJSON()
        return { body: { brand: { id: 5, name: 'Wyndham Hotels', title: 'Wyndham Hotels', parent_id: null, status: true } } }
      }
      return { body: { brands: [BRAND_A] } }
    })
    await mockBrandsList(page, { data: [], total: 0, last_page: 1, total_active: 0, total_inactive: 0 })

    await page.goto('/brands/add')
    await page.getByTestId('brand-title').fill('Wyndham Hotels')
    await page.getByTestId('brand-submit').click()

    await page.waitForURL(/\/brands\/?$/)
    expect(requestBody).toEqual({ name: 'Wyndham Hotels', title: 'Wyndham Hotels', parent_id: null, status: true })
  })

  test('shows the server error message when creation fails', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['brands.view', 'brands.create'] } })
    await mockJson(page, '/api/brands', (req) => {
      if (req.method() === 'POST') return { status: 422, body: { message: 'A brand with this title already exists.' } }
      return { body: { brands: [] } }
    })

    await page.goto('/brands/add')
    await page.getByTestId('brand-title').fill('Duplicate Brand')
    await page.getByTestId('brand-submit').click()

    await expect(page.getByTestId('brand-error')).toHaveText('A brand with this title already exists.')
    await expect(page).toHaveURL(/\/brands\/add\/?$/)
  })
})

test.describe('Brand management — edit', () => {
  test('prefills the form from the existing brand, excluding itself from Parent Brand options', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['brands.view', 'brands.edit'] } })
    await mockJson(page, '/api/brands/2', { body: { brand: BRAND_B } })
    // Note: GET /api/brands (no id) resolves via the same route unless registered after — the
    // more specific /api/brands/2 mock above is registered first and Playwright checks the most
    // recently added route first, so register the list mock afterwards.
    await mockJson(page, '/api/brands', { body: { brands: [BRAND_A, BRAND_B] } })

    await page.goto('/brands/edit?id=2')

    await expect(page.getByTestId('brand-title')).toHaveValue('Sheraton')
    await expect(page.getByTestId('brand-submit')).toHaveText('Save Changes')
    await expect(page.locator('option', { hasText: 'Marriott International' })).toHaveCount(1)
    await expect(page.locator('option', { hasText: 'Sheraton' })).toHaveCount(0)
  })

  test('updates a brand and returns to the list on success', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['brands.view', 'brands.edit'] } })
    await mockJson(page, '/api/brands/1', (req) => {
      if (req.method() === 'PUT') return { body: { brand: { ...BRAND_A, title: 'Marriott Renamed' } } }
      return { body: { brand: BRAND_A } }
    })
    await mockJson(page, '/api/brands', { body: { brands: [BRAND_A] } })

    await page.goto('/brands/edit?id=1')
    await expect(page.getByTestId('brand-title')).toHaveValue('Marriott International')
    await page.getByTestId('brand-title').fill('Marriott Renamed')
    await page.getByTestId('brand-submit').click()

    await page.waitForURL(/\/brands\/?$/)
  })

  test('shows a 403 panel instead of the form when lacking brands.edit permission', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['brands.view'] } })
    await mockJson(page, '/api/brands/2', { body: { brand: BRAND_B } })

    await page.goto('/brands/edit?id=2')

    await expect(page.getByText('Access Denied')).toBeVisible()
  })

  test('shows a fetch error with a working Retry button when loading the brand fails', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['brands.view', 'brands.edit'] } })
    let attempt = 0
    await mockJson(page, '/api/brands/1', () => {
      attempt += 1
      if (attempt === 1) return { status: 500, body: { message: 'Failed to load brand.' } }
      return { body: { brand: BRAND_A } }
    })
    await mockJson(page, '/api/brands', { body: { brands: [] } })

    await page.goto('/brands/edit?id=1')

    await expect(page.getByText('Failed to load brand.')).toBeVisible()
    await page.getByText('Retry').click()

    await expect(page.getByTestId('brand-title')).toHaveValue('Marriott International')
  })
})
