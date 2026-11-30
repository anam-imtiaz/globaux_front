import { test, expect } from '@playwright/test'
import { mockJson } from './utils'

test.describe('Forgot password', () => {
  test('blocks submission with an empty email', async ({ page }) => {
    let called = false
    await page.route('**/api/auth/forgot-password', () => { called = true })

    await page.goto('/forgot-password')
    await page.getByTestId('forgot-submit').click()

    await expect(page.getByTestId('forgot-error')).toHaveText('Please enter a valid email address.')
    expect(called).toBe(false)
  })

  test('shows an inline error for a malformed email on blur', async ({ page }) => {
    await page.goto('/forgot-password')
    await page.getByTestId('forgot-email').fill('not-an-email')
    await page.getByTestId('forgot-email').blur()

    await expect(page.getByTestId('forgot-email-error')).toHaveText('Enter a valid email address')
  })

  test('shows a generic success message that does not reveal whether the account exists', async ({ page }) => {
    await mockJson(page, '/api/auth/forgot-password', { body: {} })

    await page.goto('/forgot-password')
    await page.getByTestId('forgot-email').fill('user@example.com')
    await page.getByTestId('forgot-submit').click()

    const success = page.getByTestId('forgot-success')
    await expect(success).toContainText('If an account exists for')
    await expect(success).toContainText('user@example.com')
  })

  test('shows the server error message when the request fails', async ({ page }) => {
    await mockJson(page, '/api/auth/forgot-password', {
      status: 429,
      body: { message: 'Too many requests, try again later.' },
    })

    await page.goto('/forgot-password')
    await page.getByTestId('forgot-email').fill('user@example.com')
    await page.getByTestId('forgot-submit').click()

    await expect(page.getByTestId('forgot-error')).toHaveText('Too many requests, try again later.')
  })

  test('"Back to sign in" returns to the login page', async ({ page }) => {
    await page.goto('/forgot-password')
    await page.getByRole('link', { name: 'Back to sign in' }).click()
    await expect(page).toHaveURL(/\/login\/?$/)
  })
})

test.describe('Reset password (arrived via emailed link)', () => {
  const linkUrl = '/forgot-password?token=abc123&email=user%40example.com'

  test('shows the set-new-password form instead of the request form', async ({ page }) => {
    await page.goto(linkUrl)

    await expect(page.getByTestId('reset-new-password')).toBeVisible()
    await expect(page.getByTestId('reset-confirm-password')).toBeVisible()
    await expect(page.getByTestId('forgot-email')).toHaveCount(0)
  })

  test('blocks submission when the password does not meet the requirements', async ({ page }) => {
    let called = false
    await page.route('**/api/auth/reset-password', () => { called = true })

    await page.goto(linkUrl)
    await page.getByTestId('reset-new-password').fill('weak')
    await page.getByTestId('reset-confirm-password').fill('weak')
    await page.getByTestId('reset-submit').click()

    await expect(page.getByTestId('reset-error')).toHaveText('New password does not meet the requirements.')
    expect(called).toBe(false)
  })

  test('blocks submission when the passwords do not match', async ({ page }) => {
    await page.goto(linkUrl)
    await page.getByTestId('reset-new-password').fill('Str0ng!Pass')
    await page.getByTestId('reset-confirm-password').fill('Str0ng!Pass2')
    await page.getByTestId('reset-submit').click()

    await expect(page.getByTestId('reset-error')).toHaveText('Passwords do not match.')
  })

  test('resets the password and shows a success state with a link back to sign in', async ({ page }) => {
    await mockJson(page, '/api/auth/reset-password', { body: {} })

    await page.goto(linkUrl)
    await page.getByTestId('reset-new-password').fill('Str0ng!Pass')
    await page.getByTestId('reset-confirm-password').fill('Str0ng!Pass')
    await page.getByTestId('reset-submit').click()

    const success = page.getByTestId('reset-success')
    await expect(success).toContainText('Password reset')
    await page.getByRole('link', { name: 'Back to sign in' }).click()
    await expect(page).toHaveURL(/\/login\/?$/)
  })

  test('shows the server error message when the token is invalid or expired', async ({ page }) => {
    await mockJson(page, '/api/auth/reset-password', {
      status: 422,
      body: { message: 'This password reset token is invalid.' },
    })

    await page.goto(linkUrl)
    await page.getByTestId('reset-new-password').fill('Str0ng!Pass')
    await page.getByTestId('reset-confirm-password').fill('Str0ng!Pass')
    await page.getByTestId('reset-submit').click()

    await expect(page.getByTestId('reset-error')).toHaveText('This password reset token is invalid.')
  })

  test('"Request a new link" returns to the request form', async ({ page }) => {
    await page.goto(linkUrl)
    await page.getByRole('link', { name: 'Request a new link' }).click()
    await expect(page).toHaveURL(/\/forgot-password\/?$/)
    await expect(page.getByTestId('forgot-email')).toBeVisible()
  })
})
