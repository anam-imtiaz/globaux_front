import { test, expect } from '@playwright/test'
import { mockJson, loginAs } from './utils'

const PROFILE = {
  first_name: 'Ada',
  last_name: 'Lovelace',
  username: 'ada',
  email: 'ada@example.com',
  profile_picture: '',
}

test.describe('Update profile', () => {
  test('loads and displays the current profile', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL! })
    await mockJson(page, '/api/auth/me', { body: { user: PROFILE } })

    await page.goto('/profile')

    await expect(page.getByTestId('profile-first_name')).toHaveValue('Ada')
    await expect(page.getByTestId('profile-last_name')).toHaveValue('Lovelace')
    await expect(page.getByTestId('profile-username')).toHaveValue('ada')
    await expect(page.getByTestId('profile-email')).toHaveValue('ada@example.com')
  })

  test('rejects an invalid email without calling the save endpoint', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL! })
    await mockJson(page, '/api/auth/me', { body: { user: PROFILE } })
    let saveCalled = false
    await page.route('**/api/auth/profile', () => { saveCalled = true })

    await page.goto('/profile')
    await expect(page.getByTestId('profile-email')).toHaveValue('ada@example.com')

    // Blur explicitly before clicking Save: blurring the email field renders an inline
    // error that shifts the layout, and doing that mid-click (mousedown blurs the field
    // between Playwright's stability check and the mouseup) makes the click land on the
    // wrong element once the button has moved.
    await page.getByTestId('profile-email').fill('not-an-email')
    await page.getByTestId('profile-email').blur()
    await page.getByTestId('profile-save').click()

    await expect(page.getByTestId('profile-error')).toHaveText('Please enter a valid Email address.')
    expect(saveCalled).toBe(false)
  })

  test('saves changes and shows a confirmation', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL! })
    await mockJson(page, '/api/auth/me', { body: { user: PROFILE } })
    await mockJson(page, '/api/auth/profile', { body: { user: { ...PROFILE, first_name: 'Augusta' } } })

    await page.goto('/profile')
    await expect(page.getByTestId('profile-first_name')).toHaveValue('Ada')

    await page.getByTestId('profile-first_name').fill('Augusta')
    await page.getByTestId('profile-save').click()

    await expect(page.getByTestId('profile-save')).toHaveText('Saved!')
  })

  test('shows the server error message when saving fails', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL! })
    await mockJson(page, '/api/auth/me', { body: { user: PROFILE } })
    await mockJson(page, '/api/auth/profile', {
      status: 422,
      body: { message: 'Username already taken.' },
    })

    await page.goto('/profile')
    await expect(page.getByTestId('profile-first_name')).toHaveValue('Ada')
    await page.getByTestId('profile-save').click()

    await expect(page.getByTestId('profile-error')).toHaveText('Username already taken.')
  })

  test('uploads an avatar as multipart form data', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL! })
    await mockJson(page, '/api/auth/me', { body: { user: PROFILE } })

    let receivedContentType = ''
    await page.route('**/api/auth/profile', async (route) => {
      receivedContentType = route.request().headers()['content-type'] ?? ''
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user: PROFILE }) })
    })

    await page.goto('/profile')
    await expect(page.getByTestId('profile-first_name')).toHaveValue('Ada')

    await page.setInputFiles('[data-testid="profile-avatar-input"]', {
      name: 'avatar.png',
      mimeType: 'image/png',
      buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47]),
    })
    await page.getByTestId('profile-save').click()

    await expect(page.getByTestId('profile-save')).toHaveText('Saved!')
    expect(receivedContentType).toContain('multipart/form-data')
  })
})
