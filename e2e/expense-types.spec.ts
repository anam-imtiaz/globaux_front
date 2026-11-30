import { test, expect } from '@playwright/test'
import { mockJson, loginAs } from './utils'

const EXPENSE_TYPE_A = { id: 1, title: 'Service Expense', status: true, is_night: true, is_meeting: false, created_at: '2026-01-01' }
const EXPENSE_TYPE_B = { id: 2, title: 'Meeting Expense', status: true, is_night: false, is_meeting: true, created_at: '2026-02-01' }

async function mockExpenseTypesList(page: import('@playwright/test').Page, body: Record<string, unknown>) {
  // The list request always carries a query string (page/per_page/sort_by/sort_dir/...), so a
  // plain mockJson('/api/revenue-types', ...) suffix match would never hit it — match with a
  // trailing wildcard instead.
  await page.route('**/api/revenue-types?**', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify(body),
  }))
}

test.describe('Expense type management — list', () => {
  test('loads the list for an authorized user', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['expense-types.view', 'expense-types.create', 'expense-types.edit', 'expense-types.delete'] } })
    await mockExpenseTypesList(page, { data: [EXPENSE_TYPE_A, EXPENSE_TYPE_B], meta: { total: 2, last_page: 1 }, total_is_night: 1, total_is_meeting: 1 })

    await page.goto('/expense-types')

    await expect(page.getByTestId('expense-types-row-1')).toBeVisible()
    await expect(page.getByTestId('expense-types-row-2')).toBeVisible()
    await expect(page.getByTestId('expense-types-add')).toBeVisible()
  })

  test('hides the Add Expense Type button for a user without expense-types.create permission', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['expense-types.view', 'expense-types.edit', 'expense-types.delete'] } })
    await mockExpenseTypesList(page, { data: [EXPENSE_TYPE_A], meta: { total: 1, last_page: 1 } })

    await page.goto('/expense-types')

    await expect(page.getByTestId('expense-types-row-1')).toBeVisible()
    await expect(page.getByTestId('expense-types-add')).toHaveCount(0)
  })

  test('hides the row action menu for a user without edit or delete permission', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['expense-types.view'] } })
    await mockExpenseTypesList(page, { data: [EXPENSE_TYPE_A], meta: { total: 1, last_page: 1 } })

    await page.goto('/expense-types')

    await expect(page.getByTestId('expense-types-row-1')).toBeVisible()
    await expect(page.getByTestId('expense-types-row-1-menu')).toHaveCount(0)
  })

  test('searches the list', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['expense-types.view'] } })
    await mockExpenseTypesList(page, { data: [EXPENSE_TYPE_A, EXPENSE_TYPE_B], meta: { total: 2, last_page: 1 } })
    await page.goto('/expense-types')
    await expect(page.getByTestId('expense-types-row-2')).toBeVisible()

    let requestedUrl = ''
    await page.route('**/api/revenue-types?**', async (route) => {
      requestedUrl = route.request().url()
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ data: [EXPENSE_TYPE_A], meta: { total: 1, last_page: 1 } }),
      })
    })
    await page.getByTestId('expense-types-search').fill('Service')

    await expect(page.getByTestId('expense-types-row-2')).toHaveCount(0, { timeout: 2000 })
    expect(requestedUrl).toContain('search=Service')
  })

  test('removes an expense type after confirming the delete dialog', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['expense-types.view', 'expense-types.delete'] } })
    await mockExpenseTypesList(page, { data: [EXPENSE_TYPE_A], meta: { total: 1, last_page: 1 } })
    await page.goto('/expense-types')
    await expect(page.getByTestId('expense-types-row-1')).toBeVisible()

    await page.getByTestId('expense-types-row-1-menu').click()
    await page.getByTestId('expense-types-row-1-delete').click()
    await expect(page.getByText('Remove Expense Type')).toBeVisible()
    await expect(page.getByText(/Are you sure you want to remove/)).toContainText('Service Expense')

    let deleteMethod = ''
    await mockJson(page, '/api/revenue-types/1', (req) => { deleteMethod = req.method(); return { status: 200 } })
    await mockExpenseTypesList(page, { data: [], meta: { total: 0, last_page: 1 } })

    await page.getByTestId('expense-types-delete-confirm').click()

    await expect(page.getByText('Remove Expense Type')).toHaveCount(0)
    expect(deleteMethod).toBe('DELETE')
  })

  test('cancelling the delete dialog leaves the expense type in place', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['expense-types.view', 'expense-types.delete'] } })
    await mockExpenseTypesList(page, { data: [EXPENSE_TYPE_A], meta: { total: 1, last_page: 1 } })
    await page.goto('/expense-types')
    await expect(page.getByTestId('expense-types-row-1')).toBeVisible()

    await page.getByTestId('expense-types-row-1-menu').click()
    await page.getByTestId('expense-types-row-1-delete').click()
    await page.getByTestId('expense-types-delete-cancel').click()

    await expect(page.getByText('Remove Expense Type')).toHaveCount(0)
    await expect(page.getByTestId('expense-types-row-1')).toBeVisible()
  })

  test('shows a delete error and keeps the dialog open on failure', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['expense-types.view', 'expense-types.delete'] } })
    await mockExpenseTypesList(page, { data: [EXPENSE_TYPE_A], meta: { total: 1, last_page: 1 } })
    await page.goto('/expense-types')
    await expect(page.getByTestId('expense-types-row-1')).toBeVisible()

    await page.getByTestId('expense-types-row-1-menu').click()
    await page.getByTestId('expense-types-row-1-delete').click()

    await mockJson(page, '/api/revenue-types/1', { status: 422, body: { message: 'Expense type is in use.' } })
    await page.getByTestId('expense-types-delete-confirm').click()

    await expect(page.getByTestId('expense-types-delete-error')).toHaveText('Expense type is in use.')
    await expect(page.getByText('Remove Expense Type')).toBeVisible()
  })
})

test.describe('Expense type management — add', () => {
  test('shows a 403 panel instead of the form when lacking expense-types.create permission', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['expense-types.view'] } })

    await page.goto('/expense-types/add')

    await expect(page.getByText('Access Denied')).toBeVisible()
    await expect(page.getByTestId('expense-type-title')).toHaveCount(0)
  })

  test('requires a title before submitting', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['expense-types.view', 'expense-types.create'] } })
    let createCalled = false
    await page.route('**/api/revenue-types', (route) => {
      if (route.request().method() === 'POST') createCalled = true
      return route.continue()
    })

    await page.goto('/expense-types/add')
    await page.getByTestId('expense-type-submit').click()

    expect(createCalled).toBe(false)
    await expect(page).toHaveURL(/\/expense-types\/add\/?$/)
  })

  test('creates an expense type and returns to the list on success', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['expense-types.view', 'expense-types.create'] } })
    let requestBody: Record<string, unknown> | undefined
    await mockJson(page, '/api/revenue-types', (req) => {
      requestBody = req.postDataJSON()
      return { body: { revenue_type: { id: 5, title: 'Travel Expense', status: true, is_night: false, is_meeting: true } } }
    })
    await mockExpenseTypesList(page, { data: [], meta: { total: 0, last_page: 1 } })

    await page.goto('/expense-types/add')
    await page.getByTestId('expense-type-title').fill('Travel Expense')
    await page.getByTestId('expense-type-meeting-yes').click()
    await page.getByTestId('expense-type-submit').click()

    await page.waitForURL(/\/expense-types\/?$/)
    // Pins the form's current wire format: it sends `night`/`meeting`, not `is_night`/`is_meeting`.
    expect(requestBody).toEqual({ title: 'Travel Expense', status: true, night: false, meeting: true })
  })

  test('shows the server error message when creation fails', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['expense-types.view', 'expense-types.create'] } })
    await mockJson(page, '/api/revenue-types', { status: 422, body: { message: 'A duplicate expense type already exists.' } })

    await page.goto('/expense-types/add')
    await page.getByTestId('expense-type-title').fill('Travel Expense')
    await page.getByTestId('expense-type-submit').click()

    await expect(page.getByTestId('expense-type-error')).toHaveText('A duplicate expense type already exists.')
    await expect(page).toHaveURL(/\/expense-types\/add\/?$/)
  })
})

test.describe('Expense type management — edit', () => {
  test('prefills the form from the existing expense type', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['expense-types.view', 'expense-types.edit'] } })
    await mockJson(page, '/api/revenue-types/2', { body: { revenue_type: EXPENSE_TYPE_B } })

    await page.goto('/expense-types/edit?id=2')

    await expect(page.getByTestId('expense-type-title')).toHaveValue('Meeting Expense')
    await expect(page.getByTestId('expense-type-night-no')).toBeVisible()
    await expect(page.getByTestId('expense-type-meeting-yes')).toBeVisible()
    await expect(page.getByTestId('expense-type-submit')).toHaveText('Save Changes')
  })

  test('updates an expense type and returns to the list on success', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['expense-types.view', 'expense-types.edit'] } })
    await mockJson(page, '/api/revenue-types/1', (req) => {
      if (req.method() === 'PUT') return { body: { revenue_type: { ...EXPENSE_TYPE_A, title: 'Service Expense Renamed' } } }
      return { body: { revenue_type: EXPENSE_TYPE_A } }
    })

    await page.goto('/expense-types/edit?id=1')
    await expect(page.getByTestId('expense-type-title')).toHaveValue('Service Expense')
    await page.getByTestId('expense-type-title').fill('Service Expense Renamed')
    await page.getByTestId('expense-type-submit').click()

    await page.waitForURL(/\/expense-types\/?$/)
  })

  test('shows a 403 panel instead of the form when lacking expense-types.edit permission', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['expense-types.view'] } })
    await mockJson(page, '/api/revenue-types/2', { body: { revenue_type: EXPENSE_TYPE_B } })

    await page.goto('/expense-types/edit?id=2')

    await expect(page.getByText('Access Denied')).toBeVisible()
  })

  test('shows a fetch error with a working Retry button when loading the expense type fails', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['expense-types.view', 'expense-types.edit'] } })
    let attempt = 0
    await mockJson(page, '/api/revenue-types/1', () => {
      attempt += 1
      if (attempt === 1) return { status: 500, body: { message: 'Failed to load expense type.' } }
      return { body: { revenue_type: EXPENSE_TYPE_A } }
    })

    await page.goto('/expense-types/edit?id=1')

    await expect(page.getByText('Failed to load expense type.')).toBeVisible()
    await page.getByText('Retry').click()

    await expect(page.getByTestId('expense-type-title')).toHaveValue('Service Expense')
  })
})
