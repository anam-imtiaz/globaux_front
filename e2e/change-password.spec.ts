import { test, expect } from '@playwright/test'
import { mockJson, stubAllApi, loginAs } from './utils'

const VALID_NEW_PW = 'NewPass1!'

test.describe('Change password — forced reset after expired login (pending mode)', () => {
  test('resets the password and logs straight in when the API returns a token', async ({ page }) => {
    await stubAllApi(page)
    await mockJson(page, '/api/auth/login', { body: { password_expired: true } })

    await page.goto('/login')
    await page.getByTestId('login-username').fill('ada')
    await page.getByTestId('login-password').fill('Sup3r$ecret1!')
    await page.getByTestId('login-submit').click()
    await page.waitForURL(/\/password-expired\/?$/)

    await mockJson(page, '/api/auth/change-expired-password', {
      body: { token: 'new-token', user: { name: 'Ada Lovelace', email: 'ada@example.com', roles: [] } },
    })

    await page.getByTestId('expired-current-password').fill('Sup3r$ecret1!')
    await page.getByTestId('expired-new-password').fill(VALID_NEW_PW)
    await page.getByTestId('expired-confirm-password').fill(VALID_NEW_PW)
    await page.getByTestId('expired-submit').click()

    await page.waitForURL(/\/dashboard\/?$/)
  })

  test('rejects a new password that fails the strength rules', async ({ page }) => {
    await stubAllApi(page)
    await mockJson(page, '/api/auth/login', { body: { password_expired: true } })

    await page.goto('/login')
    await page.getByTestId('login-username').fill('ada')
    await page.getByTestId('login-password').fill('Sup3r$ecret1!')
    await page.getByTestId('login-submit').click()
    await page.waitForURL(/\/password-expired\/?$/)

    await page.getByTestId('expired-current-password').fill('Sup3r$ecret1!')
    await page.getByTestId('expired-new-password').fill('weak')
    await page.getByTestId('expired-confirm-password').fill('weak')
    await page.getByTestId('expired-submit').click()

    await expect(page.getByTestId('expired-error')).toHaveText('New password does not meet the requirements.')
  })

  test('rejects a mismatched confirmation', async ({ page }) => {
    await stubAllApi(page)
    await mockJson(page, '/api/auth/login', { body: { password_expired: true } })

    await page.goto('/login')
    await page.getByTestId('login-username').fill('ada')
    await page.getByTestId('login-password').fill('Sup3r$ecret1!')
    await page.getByTestId('login-submit').click()
    await page.waitForURL(/\/password-expired\/?$/)

    await page.getByTestId('expired-current-password').fill('Sup3r$ecret1!')
    await page.getByTestId('expired-new-password').fill(VALID_NEW_PW)
    await page.getByTestId('expired-confirm-password').fill('Different1!')
    await page.getByTestId('expired-submit').click()

    await expect(page.getByTestId('expired-error')).toHaveText('Passwords do not match.')
  })
})

test.describe('Change password — forced reset for an already-authenticated session', () => {
  test('resets the password and continues to the dashboard', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, passwordExpired: true })
    await mockJson(page, '/api/auth/change-expired-password', { body: {} })

    await page.goto('/password-expired')
    await expect(page.getByRole('heading', { name: 'Reset your password' })).toBeVisible()

    await page.getByTestId('expired-current-password').fill('CurrentPass1!')
    await page.getByTestId('expired-new-password').fill(VALID_NEW_PW)
    await page.getByTestId('expired-confirm-password').fill(VALID_NEW_PW)
    await page.getByTestId('expired-submit').click()

    await page.waitForURL(/\/dashboard\/?$/)
  })

  test('a non-expired authenticated session visiting /password-expired is redirected to /dashboard', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, passwordExpired: false })
    await page.goto('/password-expired')
    await page.waitForURL(/\/dashboard\/?$/)
  })
})

test.describe('Change password — Profile > Security (logged in, not expired)', () => {
  test('rejects mismatched passwords without calling the API', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL! })
    await page.goto('/profile')
    await page.getByTestId('settings-tab-security').click()

    await page.getByTestId('security-current-password').fill('CurrentPass1!')
    await page.getByTestId('security-new-password').fill(VALID_NEW_PW)
    await page.getByTestId('security-confirm-password').fill('Different1!')
    await page.getByTestId('security-save').click()

    await expect(page.getByTestId('security-error')).toHaveText('Passwords do not match.')
  })

  test('updates the password and shows a confirmation', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL! })
    await mockJson(page, '/api/auth/change-password', { body: {} })

    await page.goto('/profile')
    await page.getByTestId('settings-tab-security').click()

    await page.getByTestId('security-current-password').fill('CurrentPass1!')
    await page.getByTestId('security-new-password').fill(VALID_NEW_PW)
    await page.getByTestId('security-confirm-password').fill(VALID_NEW_PW)
    await page.getByTestId('security-save').click()

    await expect(page.getByTestId('security-save')).toHaveText('Updated!')
    await expect(page.getByTestId('security-current-password')).toHaveValue('')
  })

  test('shows the server error when the current password is wrong', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL! })
    await mockJson(page, '/api/auth/change-password', {
      status: 422,
      body: { message: 'Current password is incorrect.' },
    })

    await page.goto('/profile')
    await page.getByTestId('settings-tab-security').click()

    await page.getByTestId('security-current-password').fill('WrongCurrent1!')
    await page.getByTestId('security-new-password').fill(VALID_NEW_PW)
    await page.getByTestId('security-confirm-password').fill(VALID_NEW_PW)
    await page.getByTestId('security-save').click()

    await expect(page.getByTestId('security-error')).toHaveText('Current password is incorrect.')
  })
})
