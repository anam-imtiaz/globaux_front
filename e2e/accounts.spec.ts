import { test, expect } from '@playwright/test'
import { mockJson, loginAs } from './utils'

const GROUPED_RESPONSE = {
  'Ada Lovelace': {
    accounts: [
      { lead_id: 1, user_id: 5, company_title: 'Acme', do_not_call: false, last_updated: '2026-01-01', status_title: 'Active', status_color_code: '#0f0', archive: false },
    ],
  },
}

async function mockAccountsList(page: import('@playwright/test').Page, body: Record<string, unknown> = { data: GROUPED_RESPONSE }) {
  await mockJson(page, '/api/leads/accounts-with-associates', { body })
}

test.describe('Accounts — list', () => {
  test('loads the list and shows New Account for an authorized user', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['accounts.view', 'accounts.create', 'accounts.edit', 'accounts.delete'] } })
    await mockAccountsList(page)

    await page.goto('/accounts')

    await expect(page.getByTestId('accounts-row-1')).toBeVisible()
    await expect(page.getByTestId('accounts-new-account')).toBeVisible()
  })

  test('denies the whole accounts route tree without accounts.view', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: [] } })

    await page.goto('/accounts')

    await expect(page.getByText('Access Denied')).toBeVisible()
  })

  test('hides row actions for a user with only accounts.view', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['accounts.view'] } })
    await mockAccountsList(page)

    await page.goto('/accounts')

    await expect(page.getByTestId('accounts-row-1')).toBeVisible()
    await expect(page.getByTestId('accounts-new-account')).toHaveCount(0)
    await expect(page.getByTestId('accounts-row-1-edit')).toHaveCount(0)
    await expect(page.getByTestId('accounts-row-1-delete')).toHaveCount(0)
  })

  test('removes an account after confirming the delete dialog', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['accounts.view', 'accounts.delete'] } })
    await mockAccountsList(page)
    await page.goto('/accounts')
    await expect(page.getByTestId('accounts-row-1')).toBeVisible()

    await page.getByTestId('accounts-row-1-delete').click()
    await expect(page.getByText('Delete Account')).toBeVisible()

    await mockJson(page, '/api/leads/1', { status: 200 })
    await page.getByTestId('accounts-delete-confirm').click()

    await expect(page.getByText('Delete Account')).toHaveCount(0)
    await expect(page.getByTestId('accounts-row-1')).toHaveCount(0)
  })
})

test.describe('Accounts — add', () => {
  test('shows a 403 panel instead of the form when lacking accounts.create', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['accounts.view'] } })

    await page.goto('/accounts/add')

    await expect(page.getByText('Access Denied')).toBeVisible()
    await expect(page.getByTestId('account-company_name')).toHaveCount(0)
  })

  test('rejects an invalid phone number without calling the create endpoint', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['accounts.view', 'accounts.create'] } })
    let createCalled = false
    await page.route('**/api/leads', (route) => {
      if (route.request().method() === 'POST') createCalled = true
      return route.continue()
    })

    // Company Name is required and only ever populated via the ?q= param the New Account
    // search modal passes along — navigating with it here mirrors the real flow.
    await page.goto('/accounts/add?q=Acme%20Corp')
    await page.getByTestId('account-phone').fill('abc')
    // Blur explicitly before clicking Submit: blurring the phone field renders an inline
    // error that shifts the layout, and doing that mid-click (mousedown blurs the field
    // between Playwright's stability check and the mouseup) makes the click land on the
    // wrong element once the button has moved.
    await page.getByTestId('account-phone').blur()
    await page.getByTestId('account-submit').click()

    await expect(page.getByTestId('account-error')).toHaveText('Please enter a valid Phone number.')
    expect(createCalled).toBe(false)
  })

  test('creates an account and returns to the list on success', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['accounts.view', 'accounts.create'] } })
    await mockJson(page, '/api/leads', { body: { id: 42 } })

    await page.goto('/accounts/add?q=Acme%20Corp')
    await page.getByTestId('account-email').fill('new@example.com')
    await page.getByTestId('account-submit').click()

    await page.waitForURL(/\/accounts\/?$/)
  })

  test('shows the server error message when creation fails', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['accounts.view', 'accounts.create'] } })
    await mockJson(page, '/api/leads', { status: 422, body: { message: 'Company name already exists.' } })

    await page.goto('/accounts/add?q=Acme%20Corp')
    await page.getByTestId('account-submit').click()

    await expect(page.getByTestId('account-error')).toHaveText('Company name already exists.')
  })
})

test.describe('Accounts — edit', () => {
  const LEAD = { id: 9, company_title: 'Acme', lead_status: { title: 'active' }, contacts: [], associates: [], documents: [] }

  test('shows a 403 panel instead of the form when lacking accounts.edit', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['accounts.view'] } })
    await mockJson(page, '/api/leads/9', { body: { data: LEAD } })

    await page.goto('/accounts/edit?id=9')

    await expect(page.getByText('Access Denied')).toBeVisible()
  })

  test('prefills the form from the existing account', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['accounts.view', 'accounts.edit'] } })
    await mockJson(page, '/api/leads/9', { body: { data: LEAD } })
    await mockJson(page, '/api/lead-statuses', { body: { data: ['active', 'prospect'] } })

    await page.goto('/accounts/edit?id=9')

    await expect(page.getByTestId('account-company_name')).toHaveValue('Acme')
    await expect(page.getByTestId('account-lead_status')).toHaveValue('active')
  })
})

test.describe('Accounts — meetings', () => {
  const LEAD = { id: 9, company_title: 'Acme' }

  test('shows a 403 panel for the meetings list when lacking meetings.view', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['accounts.view'] } })
    await mockJson(page, '/api/leads/9/meetings', { body: { data: [] } })
    await mockJson(page, '/api/leads/9', { body: { data: LEAD } })

    await page.goto('/accounts/meetings?id=9')

    await expect(page.getByText('Access Denied')).toBeVisible()
  })

  test('shows a 403 panel for adding a meeting when lacking meetings.create', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['accounts.view', 'meetings.view'] } })
    await mockJson(page, '/api/leads/9', { body: { data: LEAD } })

    await page.goto('/accounts/meetings/add?id=9')

    await expect(page.getByText('Access Denied')).toBeVisible()
  })

  test('an authorized user creates a meeting', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['accounts.view', 'meetings.view', 'meetings.create'] } })
    await mockJson(page, '/api/leads/9', { body: { data: LEAD } })
    await mockJson(page, '/api/lead-meetings/meeting-type-list', { body: { data: [{ id: 1, title: 'Phone Call' }] } })
    await mockJson(page, '/api/leads/9/meetings', { body: { data: { id: 300 } } })

    await page.goto('/accounts/meetings/add?id=9')
    await expect(page.getByTestId('meeting-account_name')).toHaveValue('Acme')

    await page.getByTestId('meeting-start_datetime').click()
    await page.getByTestId('meeting-start_datetime-today').click()
    await page.getByTestId('meeting-submit').click()

    await page.waitForURL(/\/accounts\/meetings\/?\?id=9$/)
  })

  test('shows a validation error without a start date & time', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['accounts.view', 'meetings.view', 'meetings.create'] } })
    await mockJson(page, '/api/leads/9', { body: { data: LEAD } })
    await mockJson(page, '/api/lead-meetings/meeting-type-list', { body: { data: [{ id: 1, title: 'Phone Call' }] } })

    await page.goto('/accounts/meetings/add?id=9')
    await page.getByTestId('meeting-submit').click()

    await expect(page.getByTestId('meeting-error')).toHaveText('Start date & time is required.')
  })
})
