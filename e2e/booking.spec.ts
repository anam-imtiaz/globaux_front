import { test, expect } from '@playwright/test'
import { mockJson, loginAs } from './utils'

const BOOKING_A = { id: 1, title: 'Alpha', program_name: 'Alpha Program', company_name: 'CompanyA', property_name: 'Tower', status: 1, start_date: '2026-01-01', end_date: '2026-01-05' }

async function mockBookingsList(page: import('@playwright/test').Page, body: Record<string, unknown>) {
  // The list request always carries a query string, so a plain mockJson('/api/events', ...)
  // suffix match would never hit it — match with a trailing wildcard instead.
  await page.route('**/api/events?**', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify(body),
  }))
}

test.describe('Booking management — list', () => {
  test('loads the list and shows an authorized user the Add button', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['booking.view', 'booking.create', 'booking.edit', 'booking.delete'] } })
    await mockBookingsList(page, { data: [BOOKING_A], total: 1, last_page: 1, stats: { scheduled: 1, consumed: 0, cancelled: 0 } })

    await page.goto('/booking')

    await expect(page.getByTestId('booking-row-1')).toBeVisible()
    await expect(page.getByTestId('booking-add')).toBeVisible()
  })

  test('denies the whole booking route tree without booking.view', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: [] } })

    await page.goto('/booking')

    await expect(page.getByText('Access Denied')).toBeVisible()
  })

  test('hides row actions for a user with only booking.view', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['booking.view'] } })
    await mockBookingsList(page, { data: [BOOKING_A], total: 1, last_page: 1, stats: { scheduled: 1, consumed: 0, cancelled: 0 } })

    await page.goto('/booking')

    await expect(page.getByTestId('booking-row-1')).toBeVisible()
    await expect(page.getByTestId('booking-add')).toHaveCount(0)
    await expect(page.getByTestId('booking-row-1-edit')).toHaveCount(0)
    await expect(page.getByTestId('booking-row-1-pickup')).toHaveCount(0)
    await expect(page.getByTestId('booking-row-1-cancel')).toHaveCount(0)
  })

  test('filters by status and updates the request', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['booking.view'] } })
    await mockBookingsList(page, { data: [BOOKING_A], total: 1, last_page: 1, stats: { scheduled: 1, consumed: 0, cancelled: 0 } })
    await page.goto('/booking')
    await expect(page.getByTestId('booking-row-1')).toBeVisible()

    let requestedUrl = ''
    await page.route('**/api/events?**', async (route) => {
      requestedUrl = route.request().url()
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: [], total: 0, last_page: 1, stats: { scheduled: 0, consumed: 0, cancelled: 1 } }) })
    })
    await page.getByTestId('booking-filter-cancelled').click()

    await expect(page.getByTestId('booking-row-1')).toHaveCount(0)
    expect(requestedUrl).toContain('status=99')
  })
})

test.describe('Booking management — add', () => {
  test('shows a 403 panel instead of the form when lacking booking.create', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['booking.view'] } })

    await page.goto('/booking/add')

    await expect(page.getByText('Access Denied')).toBeVisible()
    await expect(page.getByTestId('booking-title')).toHaveCount(0)
  })

  test('an authorized user reaches the Add Booking wizard', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['booking.view', 'booking.create'] } })

    await page.goto('/booking/add')

    await expect(page.getByText('Add Booking')).toBeVisible()
    await expect(page.getByTestId('booking-title')).toBeVisible()
    await expect(page.getByText('Step 1 of 6 — Basic Info')).toBeVisible()
  })
})

test.describe('Booking management — edit', () => {
  test('shows a 403 panel instead of the form when lacking booking.edit', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['booking.view'] } })
    await mockJson(page, '/api/events/1', { body: { event: BOOKING_A } })

    await page.goto('/booking/edit?id=1')

    await expect(page.getByText('Access Denied')).toBeVisible()
  })

  test('prefills the form from the existing booking', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['booking.view', 'booking.edit'] } })
    await mockJson(page, '/api/events/1', { body: { event: { ...BOOKING_A, title: 'Alpha' } } })

    await page.goto('/booking/edit?id=1')

    await expect(page.getByTestId('booking-title')).toHaveValue('Alpha')
    await expect(page.getByTestId('booking-submit')).toHaveCount(0) // submit only shown on last step
  })
})

test.describe('Booking management — pickup / account update', () => {
  test('shows a 403 panel for Pickup when lacking booking.edit', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['booking.view'] } })
    await mockJson(page, '/api/events/1', { body: { event: BOOKING_A } })

    await page.goto('/booking/pickup?id=1')

    await expect(page.getByText('Access Denied')).toBeVisible()
  })

  test('shows a 403 panel for Account Update when lacking booking.edit', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['booking.view'] } })
    await mockJson(page, '/api/events/1', { body: { event: BOOKING_A } })

    await page.goto('/booking/account-update?id=1')

    await expect(page.getByText('Access Denied')).toBeVisible()
  })

  test('an authorized user reaches the Pickup form', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['booking.view', 'booking.edit'] } })
    await mockJson(page, '/api/events/1', { body: { event: BOOKING_A } })

    await page.goto('/booking/pickup?id=1')

    // The page also renders a "Pickup Report" button and a "Booking Items — Pickup"
    // heading once the booking loads, so a plain getByText('Pickup') is ambiguous —
    // scope to the page's own title heading.
    await expect(page.getByRole('heading', { name: 'Pickup', exact: true })).toBeVisible()
    await expect(page.getByTestId('pickup-submit')).toBeVisible()
  })
})

test.describe('Booking management — cancel', () => {
  test('shows a 403 panel instead of the page when lacking booking.delete', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['booking.view'] } })
    await mockJson(page, '/api/events/1', { body: { event: BOOKING_A } })

    await page.goto('/booking/cancel?id=1')

    await expect(page.getByText('Access Denied')).toBeVisible()
  })

  test('cancels a booking with a comment and returns to the list', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['booking.view', 'booking.delete'] } })
    await mockJson(page, '/api/events/1', { body: { event: BOOKING_A } })

    await page.goto('/booking/cancel?id=1')
    await expect(page.getByText('Cancel Booking')).toBeVisible()

    let deleteBody: unknown = null
    await mockJson(page, '/api/events/1', (req) => {
      if (req.method() === 'DELETE') deleteBody = req.postDataJSON()
      return { status: 200 }
    })

    await page.getByTestId('booking-cancel-comment').fill('No longer needed.')
    await page.getByTestId('booking-cancel-confirm').click()

    await page.waitForURL(/\/booking\/?$/)
    expect(deleteBody).toEqual({ comment: 'No longer needed.' })
  })

  test('shows the server error message when cancellation fails', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['booking.view', 'booking.delete'] } })
    await mockJson(page, '/api/events/1', { body: { event: BOOKING_A } })
    await page.goto('/booking/cancel?id=1')
    await expect(page.getByText('Cancel Booking')).toBeVisible()

    await mockJson(page, '/api/events/1', { status: 422, body: { message: 'Booking has open invoices.' } })
    await page.getByTestId('booking-cancel-confirm').click()

    await expect(page.getByTestId('booking-cancel-error')).toHaveText('Booking has open invoices.')
    await expect(page).toHaveURL(/\/booking\/cancel\/?\?id=1$/)
  })

  test('shows a read-only view with no confirm button for an already-cancelled booking', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { permissions: ['booking.view', 'booking.delete'] } })
    await mockJson(page, '/api/events/1', { body: { event: { ...BOOKING_A, status: 99, cancel_comments: 'Client withdrew.' } } })

    await page.goto('/booking/cancel?id=1')

    await expect(page.getByText('Cancelled Booking')).toBeVisible()
    await expect(page.getByTestId('booking-cancel-comment')).toHaveValue('Client withdrew.')
    await expect(page.getByTestId('booking-cancel-confirm')).toHaveCount(0)
  })
})
