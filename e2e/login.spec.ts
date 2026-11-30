import { test, expect } from '@playwright/test'
import { mockJson, stubAllApi } from './utils'

test.describe('Login', () => {
  test('signs in with valid credentials and lands on the dashboard', async ({ page }) => {
    await stubAllApi(page)
    await mockJson(page, '/api/auth/login', {
      body: { token: 'tok-abc', user: { name: 'Ada Lovelace', email: 'ada@example.com', roles: [] } },
    })

    await page.goto('/login')
    await page.getByTestId('login-username').fill('ada')
    await page.getByTestId('login-password').fill('Sup3r$ecret1!')
    await page.getByTestId('login-submit').click()

    await page.waitForURL(/\/dashboard\/?$/)
  })

  test('shows an error banner for invalid credentials and stays on the login page', async ({ page }) => {
    await mockJson(page, '/api/auth/login', {
      status: 401,
      body: { message: 'Invalid username or password.' },
    })

    await page.goto('/login')
    await page.getByTestId('login-username').fill('ada')
    await page.getByTestId('login-password').fill('wrong-password')
    await page.getByTestId('login-submit').click()

    await expect(page.getByTestId('login-error')).toHaveText('Invalid username or password.')
    await expect(page).toHaveURL(/\/login\/?$/)
  })

  test('redirects to the forced password reset page when the password has expired', async ({ page }) => {
    await mockJson(page, '/api/auth/login', { body: { password_expired: true } })

    await page.goto('/login')
    await page.getByTestId('login-username').fill('ada')
    await page.getByTestId('login-password').fill('Sup3r$ecret1!')
    await page.getByTestId('login-submit').click()

    await page.waitForURL(/\/password-expired\/?$/)
    await expect(page.getByRole('heading', { name: 'Reset your password' })).toBeVisible()
  })

  test('toggles password visibility', async ({ page }) => {
    await page.goto('/login')
    const passwordInput = page.getByTestId('login-password')
    await passwordInput.fill('Sup3r$ecret1!')
    await expect(passwordInput).toHaveAttribute('type', 'password')

    await page.getByRole('button', { name: 'Show password' }).click()
    await expect(passwordInput).toHaveAttribute('type', 'text')
  })

  test('"Forgot password?" link navigates to the reset request page', async ({ page }) => {
    await page.goto('/login')
    await page.getByRole('link', { name: 'Forgot password?' }).click()
    await expect(page).toHaveURL(/\/forgot-password\/?$/)
  })

  test('an unauthenticated visit to a protected page redirects to /login', async ({ page }) => {
    await page.goto('/settings')
    await expect(page).toHaveURL(/\/login\/?$/)
  })
})
