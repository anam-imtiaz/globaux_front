import { test, expect } from '@playwright/test'
import { mockJson, loginAs } from './utils'

const USER_A = { id: 1, first_name: 'Ada', last_name: 'Lovelace', username: 'ada', email: 'ada@example.com', status: 'active', created_at: '2026-01-01' }
const USER_B = { id: 2, first_name: 'Grace', last_name: 'Hopper', username: 'grace', email: 'grace@example.com', status: 'inactive', created_at: '2026-02-01' }

async function mockUsersList(page: import('@playwright/test').Page, body: Record<string, unknown>) {
  // The list request always carries a query string (page/per_page/sort/order/...), so a
  // plain mockJson('/api/users', ...) suffix match would never hit it — match with a
  // trailing wildcard instead.
  await page.route('**/api/users?**', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify(body),
  }))
}

test.describe('User management — list', () => {
  test('loads the list and shows stats for an authorized user', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['users.view', 'users.create', 'users.edit', 'users.delete'] } })
    await mockUsersList(page, { data: [USER_A, USER_B], total: 2, last_page: 1, total_active: 1, total_inactive: 1 })

    await page.goto('/users')

    await expect(page.getByTestId('users-row-1')).toBeVisible()
    await expect(page.getByTestId('users-row-2')).toBeVisible()
    await expect(page.getByTestId('users-add')).toBeVisible()
  })

  test('hides the Add User button for a user without users.create permission', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['users.view', 'users.edit', 'users.delete'] } })
    await mockUsersList(page, { data: [USER_A], total: 1, last_page: 1, total_active: 1, total_inactive: 0 })

    await page.goto('/users')

    await expect(page.getByTestId('users-row-1')).toBeVisible()
    await expect(page.getByTestId('users-add')).toHaveCount(0)
  })

  test('filters the list by status', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['users.view'] } })
    await mockUsersList(page, { data: [USER_A, USER_B], total: 2, last_page: 1, total_active: 1, total_inactive: 1 })
    await page.goto('/users')
    await expect(page.getByTestId('users-row-2')).toBeVisible()

    let requestedUrl = ''
    await page.route('**/api/users?**', async (route) => {
      requestedUrl = route.request().url()
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ data: [USER_A], total: 1, last_page: 1, total_active: 1, total_inactive: 0 }),
      })
    })
    await page.getByTestId('users-filter-active').click()

    await expect(page.getByTestId('users-row-2')).toHaveCount(0)
    await expect(page.getByTestId('users-row-1')).toBeVisible()
    expect(requestedUrl).toContain('status=active')
  })

  test('removes a user after confirming the delete dialog', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['users.view', 'users.delete'] } })
    await mockUsersList(page, { data: [USER_A], total: 1, last_page: 1, total_active: 1, total_inactive: 0 })
    await page.goto('/users')
    await expect(page.getByTestId('users-row-1')).toBeVisible()

    await page.getByTestId('users-row-1-menu').click()
    await page.getByTestId('users-row-1-delete').click()
    await expect(page.getByText('Remove User')).toBeVisible()
    await expect(page.getByText(/Are you sure you want to remove/)).toContainText('Ada Lovelace')

    let deleteMethod = ''
    await mockJson(page, '/api/users/1', (req) => { deleteMethod = req.method(); return { status: 200 } })
    await mockUsersList(page, { data: [], total: 0, last_page: 1, total_active: 0, total_inactive: 0 })

    await page.getByTestId('users-delete-confirm').click()

    await expect(page.getByText('Remove User')).toHaveCount(0)
    expect(deleteMethod).toBe('DELETE')
  })

  test('cancelling the delete dialog leaves the user in place', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['users.view', 'users.delete'] } })
    await mockUsersList(page, { data: [USER_A], total: 1, last_page: 1, total_active: 1, total_inactive: 0 })
    await page.goto('/users')
    await expect(page.getByTestId('users-row-1')).toBeVisible()

    await page.getByTestId('users-row-1-menu').click()
    await page.getByTestId('users-row-1-delete').click()
    await page.getByTestId('users-delete-cancel').click()

    await expect(page.getByText('Remove User')).toHaveCount(0)
    await expect(page.getByTestId('users-row-1')).toBeVisible()
  })
})

test.describe('User management — add', () => {
  test('shows a 403 panel instead of the form when lacking users.create permission', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['users.view'] } })

    await page.goto('/users/add')

    await expect(page.getByText('Access Denied')).toBeVisible()
    await expect(page.getByTestId('user-first_name')).toHaveCount(0)
  })

  test('rejects a weak password without calling the create endpoint', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['users.view', 'users.create'] } })
    let createCalled = false
    await page.route('**/api/users', (route) => {
      if (route.request().method() === 'POST') createCalled = true
      return route.continue()
    })

    await page.goto('/users/add')
    await page.getByTestId('user-first_name').fill('New')
    await page.getByTestId('user-last_name').fill('Hire')
    await page.getByTestId('user-username').fill('newhire')
    await page.getByTestId('user-email').fill('newhire@example.com')
    await page.getByTestId('user-password').fill('weak')
    await page.getByTestId('user-confirm_password').fill('weak')
    await page.getByTestId('user-submit').click()

    await expect(page.getByTestId('user-password-error')).toHaveText('Password does not meet the requirements.')
    expect(createCalled).toBe(false)
  })

  test('creates a user and returns to the list on success', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['users.view', 'users.create'] } })
    await mockJson(page, '/api/users', {
      body: { user: { id: 5, first_name: 'New', last_name: 'Hire', username: 'newhire', email: 'newhire@example.com', status: 'active' } },
    })
    await mockUsersList(page, { data: [], total: 0, last_page: 1, total_active: 0, total_inactive: 0 })

    await page.goto('/users/add')
    await page.getByTestId('user-first_name').fill('New')
    await page.getByTestId('user-last_name').fill('Hire')
    await page.getByTestId('user-username').fill('newhire')
    await page.getByTestId('user-email').fill('newhire@example.com')
    await page.getByTestId('user-password').fill('Str0ng!Pass')
    await page.getByTestId('user-confirm_password').fill('Str0ng!Pass')
    await page.getByTestId('user-submit').click()

    await page.waitForURL(/\/users\/?$/)
  })

  test('shows the server error message when creation fails', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['users.view', 'users.create'] } })
    await mockJson(page, '/api/users', { status: 422, body: { message: 'Username already taken.' } })

    await page.goto('/users/add')
    await page.getByTestId('user-first_name').fill('New')
    await page.getByTestId('user-last_name').fill('Hire')
    await page.getByTestId('user-username').fill('newhire')
    await page.getByTestId('user-email').fill('newhire@example.com')
    await page.getByTestId('user-password').fill('Str0ng!Pass')
    await page.getByTestId('user-confirm_password').fill('Str0ng!Pass')
    await page.getByTestId('user-submit').click()

    await expect(page.getByTestId('user-error')).toHaveText('Username already taken.')
    await expect(page).toHaveURL(/\/users\/add\/?$/)
  })
})

test.describe('User management — edit', () => {
  test('prefills the form from the existing user', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { id: 99, permissions: ['users.view', 'users.edit'] } })
    await mockJson(page, '/api/users/2', { body: { user: USER_B } })

    await page.goto('/users/edit?id=2')

    await expect(page.getByTestId('user-first_name')).toHaveValue('Grace')
    await expect(page.getByTestId('user-last_name')).toHaveValue('Hopper')
    await expect(page.getByTestId('user-email')).toHaveValue('grace@example.com')
    await expect(page.getByTestId('user-submit')).toHaveText('Save Changes')
  })

  test('locks the role field when a user edits their own account', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { id: 1, permissions: ['users.view', 'users.edit'] } })
    await mockJson(page, '/api/users/1', { body: { user: USER_A } })

    await page.goto('/users/edit?id=1')

    await expect(page.getByTestId('user-role')).toBeDisabled()
    await expect(page.getByText('You cannot change your own role.')).toBeVisible()
  })

  test('shows a 403 panel instead of the form when lacking users.edit permission', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['users.view'] } })
    await mockJson(page, '/api/users/2', { body: { user: USER_B } })

    await page.goto('/users/edit?id=2')

    await expect(page.getByText('Access Denied')).toBeVisible()
  })
})
