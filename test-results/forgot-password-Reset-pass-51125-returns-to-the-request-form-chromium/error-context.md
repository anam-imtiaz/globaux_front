# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: forgot-password.spec.ts >> Reset password (arrived via emailed link) >> "Request a new link" returns to the request form
- Location: e2e\forgot-password.spec.ts:117:7

# Error details

```
Test timeout of 30000ms exceeded.
```

```
Error: locator.click: Test timeout of 30000ms exceeded.
Call log:
  - waiting for getByRole('link', { name: 'Request a new link' })

```

# Page snapshot

```yaml
- generic [active] [ref=e1]:
  - generic [ref=e3]:
    - img "GlobauxSource" [ref=e6]
    - generic [ref=e7]:
      - generic [ref=e8]:
        - heading "Set a new password" [level=2] [ref=e9]
        - paragraph [ref=e10]: Choose a new password to finish resetting your account.
      - generic [ref=e11]:
        - generic [ref=e12]:
          - generic [ref=e13]: New password
          - generic [ref=e14]:
            - textbox "••••••••" [ref=e15]
            - button "Show password" [ref=e16] [cursor=pointer]
        - generic [ref=e20]:
          - generic [ref=e21]: Confirm new password
          - generic [ref=e22]:
            - textbox "••••••••" [ref=e23]
            - button "Show password" [ref=e24] [cursor=pointer]
        - button "Reset password" [ref=e28] [cursor=pointer]
  - alert [ref=e31]
```

# Test source

```ts
  19  |     await page.getByTestId('forgot-email').blur()
  20  | 
  21  |     await expect(page.getByTestId('forgot-email-error')).toHaveText('Enter a valid email address')
  22  |   })
  23  | 
  24  |   test('shows a generic success message that does not reveal whether the account exists', async ({ page }) => {
  25  |     await mockJson(page, '/api/auth/forgot-password', { body: {} })
  26  | 
  27  |     await page.goto('/forgot-password')
  28  |     await page.getByTestId('forgot-email').fill('user@example.com')
  29  |     await page.getByTestId('forgot-submit').click()
  30  | 
  31  |     const success = page.getByTestId('forgot-success')
  32  |     await expect(success).toContainText('If an account exists for')
  33  |     await expect(success).toContainText('user@example.com')
  34  |   })
  35  | 
  36  |   test('shows the server error message when the request fails', async ({ page }) => {
  37  |     await mockJson(page, '/api/auth/forgot-password', {
  38  |       status: 429,
  39  |       body: { message: 'Too many requests, try again later.' },
  40  |     })
  41  | 
  42  |     await page.goto('/forgot-password')
  43  |     await page.getByTestId('forgot-email').fill('user@example.com')
  44  |     await page.getByTestId('forgot-submit').click()
  45  | 
  46  |     await expect(page.getByTestId('forgot-error')).toHaveText('Too many requests, try again later.')
  47  |   })
  48  | 
  49  |   test('"Back to sign in" returns to the login page', async ({ page }) => {
  50  |     await page.goto('/forgot-password')
  51  |     await page.getByRole('link', { name: 'Back to sign in' }).click()
  52  |     await expect(page).toHaveURL(/\/login\/?$/)
  53  |   })
  54  | })
  55  | 
  56  | test.describe('Reset password (arrived via emailed link)', () => {
  57  |   const linkUrl = '/forgot-password?token=abc123&email=user%40example.com'
  58  | 
  59  |   test('shows the set-new-password form instead of the request form', async ({ page }) => {
  60  |     await page.goto(linkUrl)
  61  | 
  62  |     await expect(page.getByTestId('reset-new-password')).toBeVisible()
  63  |     await expect(page.getByTestId('reset-confirm-password')).toBeVisible()
  64  |     await expect(page.getByTestId('forgot-email')).toHaveCount(0)
  65  |   })
  66  | 
  67  |   test('blocks submission when the password does not meet the requirements', async ({ page }) => {
  68  |     let called = false
  69  |     await page.route('**/api/auth/reset-password', () => { called = true })
  70  | 
  71  |     await page.goto(linkUrl)
  72  |     await page.getByTestId('reset-new-password').fill('weak')
  73  |     await page.getByTestId('reset-confirm-password').fill('weak')
  74  |     await page.getByTestId('reset-submit').click()
  75  | 
  76  |     await expect(page.getByTestId('reset-error')).toHaveText('New password does not meet the requirements.')
  77  |     expect(called).toBe(false)
  78  |   })
  79  | 
  80  |   test('blocks submission when the passwords do not match', async ({ page }) => {
  81  |     await page.goto(linkUrl)
  82  |     await page.getByTestId('reset-new-password').fill('Str0ng!Pass')
  83  |     await page.getByTestId('reset-confirm-password').fill('Str0ng!Pass2')
  84  |     await page.getByTestId('reset-submit').click()
  85  | 
  86  |     await expect(page.getByTestId('reset-error')).toHaveText('Passwords do not match.')
  87  |   })
  88  | 
  89  |   test('resets the password and shows a success state with a link back to sign in', async ({ page }) => {
  90  |     await mockJson(page, '/api/auth/reset-password', { body: {} })
  91  | 
  92  |     await page.goto(linkUrl)
  93  |     await page.getByTestId('reset-new-password').fill('Str0ng!Pass')
  94  |     await page.getByTestId('reset-confirm-password').fill('Str0ng!Pass')
  95  |     await page.getByTestId('reset-submit').click()
  96  | 
  97  |     const success = page.getByTestId('reset-success')
  98  |     await expect(success).toContainText('Password reset')
  99  |     await page.getByRole('link', { name: 'Back to sign in' }).click()
  100 |     await expect(page).toHaveURL(/\/login\/?$/)
  101 |   })
  102 | 
  103 |   test('shows the server error message when the token is invalid or expired', async ({ page }) => {
  104 |     await mockJson(page, '/api/auth/reset-password', {
  105 |       status: 422,
  106 |       body: { message: 'This password reset token is invalid.' },
  107 |     })
  108 | 
  109 |     await page.goto(linkUrl)
  110 |     await page.getByTestId('reset-new-password').fill('Str0ng!Pass')
  111 |     await page.getByTestId('reset-confirm-password').fill('Str0ng!Pass')
  112 |     await page.getByTestId('reset-submit').click()
  113 | 
  114 |     await expect(page.getByTestId('reset-error')).toHaveText('This password reset token is invalid.')
  115 |   })
  116 | 
  117 |   test('"Request a new link" returns to the request form', async ({ page }) => {
  118 |     await page.goto(linkUrl)
> 119 |     await page.getByRole('link', { name: 'Request a new link' }).click()
      |                                                                  ^ Error: locator.click: Test timeout of 30000ms exceeded.
  120 |     await expect(page).toHaveURL(/\/forgot-password\/?$/)
  121 |     await expect(page.getByTestId('forgot-email')).toBeVisible()
  122 |   })
  123 | })
  124 | 
```