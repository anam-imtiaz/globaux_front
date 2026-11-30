import { test, expect } from '@playwright/test'
import { mockJson, loginAs } from './utils'

const PROPERTY_A = { id: 1, title: 'Grand Hyatt Dubai', address_1: '1 Sheikh Zayed Rd', status: true, created_at: '2026-01-01' }
const PROPERTY_B = { id: 2, title: 'Ritz Carlton Riyadh', address_1: '2 King Fahd Rd', status: false, created_at: '2026-02-01' }

test.describe('Brand property management — list', () => {
  test('loads the list and shows stats for an authorized user', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['brand-properties.view', 'brand-properties.create', 'brand-properties.edit', 'brand-properties.delete'] } })
    await mockJson(page, '/api/brand-properties', { body: { data: [PROPERTY_A, PROPERTY_B] } })

    await page.goto('/brand-properties')

    await expect(page.getByTestId('brand-properties-row-1')).toBeVisible()
    await expect(page.getByTestId('brand-properties-row-2')).toBeVisible()
    await expect(page.getByTestId('brand-properties-add')).toBeVisible()
  })

  test('hides the Add Property button for a user without brand-properties.create permission', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['brand-properties.view', 'brand-properties.edit', 'brand-properties.delete'] } })
    await mockJson(page, '/api/brand-properties', { body: { data: [PROPERTY_A] } })

    await page.goto('/brand-properties')

    await expect(page.getByTestId('brand-properties-row-1')).toBeVisible()
    await expect(page.getByTestId('brand-properties-add')).toHaveCount(0)
  })

  test('hides the row action menu and export button for a user without edit/delete permission', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['brand-properties.view'] } })
    await mockJson(page, '/api/brand-properties', { body: { data: [PROPERTY_A] } })

    await page.goto('/brand-properties')

    await expect(page.getByTestId('brand-properties-row-1')).toBeVisible()
    await expect(page.getByTestId('brand-properties-row-1-menu')).toHaveCount(0)
    await expect(page.getByTestId('brand-properties-export')).toHaveCount(0)
  })

  test('filters the list by status, client-side', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['brand-properties.view'] } })
    await mockJson(page, '/api/brand-properties', { body: { data: [PROPERTY_A, PROPERTY_B] } })

    await page.goto('/brand-properties')
    await expect(page.getByTestId('brand-properties-row-2')).toBeVisible()

    await page.getByTestId('brand-properties-filter-inactive').click()

    await expect(page.getByTestId('brand-properties-row-1')).toHaveCount(0)
    await expect(page.getByTestId('brand-properties-row-2')).toBeVisible()
  })

  test('searches the list by title or address, client-side', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['brand-properties.view'] } })
    await mockJson(page, '/api/brand-properties', { body: { data: [PROPERTY_A, PROPERTY_B] } })

    await page.goto('/brand-properties')
    await expect(page.getByTestId('brand-properties-row-2')).toBeVisible()

    await page.getByTestId('brand-properties-search').fill('King Fahd')

    await expect(page.getByTestId('brand-properties-row-1')).toHaveCount(0)
    await expect(page.getByTestId('brand-properties-row-2')).toBeVisible()
  })

  test('removes a property after confirming the delete dialog, without a refetch', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['brand-properties.view', 'brand-properties.delete'] } })
    await mockJson(page, '/api/brand-properties', { body: { data: [PROPERTY_A] } })

    await page.goto('/brand-properties')
    await expect(page.getByTestId('brand-properties-row-1')).toBeVisible()

    await page.getByTestId('brand-properties-row-1-menu').click()
    await page.getByTestId('brand-properties-row-1-delete').click()
    await expect(page.getByText('Remove Property')).toBeVisible()
    await expect(page.getByText(/Are you sure you want to remove/)).toContainText('Grand Hyatt Dubai')

    let deleteMethod = ''
    await mockJson(page, '/api/brand-properties/1', (req) => { deleteMethod = req.method(); return { status: 200 } })

    await page.getByTestId('brand-properties-delete-confirm').click()

    await expect(page.getByText('Remove Property')).toHaveCount(0)
    await expect(page.getByTestId('brand-properties-row-1')).toHaveCount(0)
    expect(deleteMethod).toBe('DELETE')
  })

  test('cancelling the delete dialog leaves the property in place', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['brand-properties.view', 'brand-properties.delete'] } })
    await mockJson(page, '/api/brand-properties', { body: { data: [PROPERTY_A] } })

    await page.goto('/brand-properties')
    await expect(page.getByTestId('brand-properties-row-1')).toBeVisible()

    await page.getByTestId('brand-properties-row-1-menu').click()
    await page.getByTestId('brand-properties-row-1-delete').click()
    await page.getByTestId('brand-properties-delete-cancel').click()

    await expect(page.getByText('Remove Property')).toHaveCount(0)
    await expect(page.getByTestId('brand-properties-row-1')).toBeVisible()
  })

  test('shows a delete error and keeps the dialog open on failure', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['brand-properties.view', 'brand-properties.delete'] } })
    await mockJson(page, '/api/brand-properties', { body: { data: [PROPERTY_A] } })

    await page.goto('/brand-properties')
    await expect(page.getByTestId('brand-properties-row-1')).toBeVisible()

    await page.getByTestId('brand-properties-row-1-menu').click()
    await page.getByTestId('brand-properties-row-1-delete').click()

    await mockJson(page, '/api/brand-properties/1', { status: 422, body: { message: 'Cannot remove a property with bookings.' } })
    await page.getByTestId('brand-properties-delete-confirm').click()

    await expect(page.getByTestId('brand-properties-delete-error')).toHaveText('Cannot remove a property with bookings.')
    await expect(page.getByText('Remove Property')).toBeVisible()
  })
})

test.describe('Brand property management — add', () => {
  test('shows a 403 panel instead of the form when lacking brand-properties.create permission', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['brand-properties.view'] } })

    await page.goto('/brand-properties/add')

    await expect(page.getByText('Access Denied')).toBeVisible()
    await expect(page.getByTestId('brand-property-title')).toHaveCount(0)
  })

  test('requires a title before submitting', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['brand-properties.view', 'brand-properties.create'] } })
    let createCalled = false
    await page.route('**/api/brand-properties', (route) => {
      if (route.request().method() === 'POST') createCalled = true
      return route.continue()
    })

    await page.goto('/brand-properties/add')
    await page.getByTestId('brand-property-submit').click()

    expect(createCalled).toBe(false)
    await expect(page).toHaveURL(/\/brand-properties\/add\/?$/)
  })

  test('creates a property with only the title and nulls every blank optional field', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['brand-properties.view', 'brand-properties.create'] } })
    let requestBody: Record<string, unknown> | undefined
    await mockJson(page, '/api/brand-properties', (req) => {
      if (req.method() === 'POST') {
        requestBody = req.postDataJSON()
        return { body: { brand_property: { id: 5, title: 'New Property', status: true } } }
      }
      return { body: { data: [] } }
    })

    await page.goto('/brand-properties/add')
    await page.getByTestId('brand-property-title').fill('New Property')
    await page.getByTestId('brand-property-submit').click()

    await page.waitForURL(/\/brand-properties\/?$/)
    expect(requestBody).toEqual({
      title: 'New Property',
      brand_id: null,
      property_type: null,
      property_legal_name: null,
      address_1: null,
      address_2: null,
      city: null,
      state: null,
      zip_code: null,
      country_id: null,
      distance_from_airport: null,
      status: true,
    })
  })

  test('shows the server error message when creation fails', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['brand-properties.view', 'brand-properties.create'] } })
    await mockJson(page, '/api/brand-properties', (req) => {
      if (req.method() === 'POST') return { status: 422, body: { message: 'A property with this title already exists.' } }
      return { body: { data: [] } }
    })

    await page.goto('/brand-properties/add')
    await page.getByTestId('brand-property-title').fill('Duplicate Property')
    await page.getByTestId('brand-property-submit').click()

    await expect(page.getByTestId('brand-property-error')).toHaveText('A property with this title already exists.')
    await expect(page).toHaveURL(/\/brand-properties\/add\/?$/)
  })
})

test.describe('Brand property management — edit', () => {
  test('prefills the form from the existing property', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['brand-properties.view', 'brand-properties.edit'] } })
    await mockJson(page, '/api/brand-properties/2', { body: { brand_property: PROPERTY_B } })

    await page.goto('/brand-properties/edit?id=2')

    await expect(page.getByTestId('brand-property-title')).toHaveValue('Ritz Carlton Riyadh')
    await expect(page.getByTestId('brand-property-address_1')).toHaveValue('2 King Fahd Rd')
    await expect(page.getByTestId('brand-property-status-inactive')).toBeVisible()
    await expect(page.getByTestId('brand-property-submit')).toHaveText('Save Changes')
  })

  test('updates a property and returns to the list on success', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['brand-properties.view', 'brand-properties.edit'] } })
    await mockJson(page, '/api/brand-properties/1', (req) => {
      if (req.method() === 'PUT') return { body: { brand_property: { ...PROPERTY_A, title: 'Grand Hyatt Dubai Renamed' } } }
      return { body: { brand_property: PROPERTY_A } }
    })

    await page.goto('/brand-properties/edit?id=1')
    await expect(page.getByTestId('brand-property-title')).toHaveValue('Grand Hyatt Dubai')
    await page.getByTestId('brand-property-title').fill('Grand Hyatt Dubai Renamed')
    await page.getByTestId('brand-property-submit').click()

    await page.waitForURL(/\/brand-properties\/?$/)
  })

  test('shows a 403 panel instead of the form when lacking brand-properties.edit permission', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['brand-properties.view'] } })
    await mockJson(page, '/api/brand-properties/2', { body: { brand_property: PROPERTY_B } })

    await page.goto('/brand-properties/edit?id=2')

    await expect(page.getByText('Access Denied')).toBeVisible()
  })

  test('shows a fetch error with a working Retry button when loading the property fails', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['brand-properties.view', 'brand-properties.edit'] } })
    let attempt = 0
    await mockJson(page, '/api/brand-properties/1', () => {
      attempt += 1
      if (attempt === 1) return { status: 500, body: { message: 'Failed to load brand property.' } }
      return { body: { brand_property: PROPERTY_A } }
    })

    await page.goto('/brand-properties/edit?id=1')

    await expect(page.getByText('Failed to load brand property.')).toBeVisible()
    await page.getByText('Retry').click()

    await expect(page.getByTestId('brand-property-title')).toHaveValue('Grand Hyatt Dubai')
  })
})
