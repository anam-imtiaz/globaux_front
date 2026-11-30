import type { Page, BrowserContext } from '@playwright/test'

type JsonMock = { status?: number; body?: unknown }

/** Fulfils every /api/** request with an empty 200 JSON body, so pages that
 *  fetch unrelated data after a redirect (e.g. the dashboard) don't hang or
 *  error on real network calls the test doesn't care about. Register test-specific
 *  mocks with `mockJson` afterwards — Playwright tries the most recently added
 *  matching route first. */
export async function stubAllApi(page: Page) {
  await page.route('**/api/**', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: '{}',
  }))
}

/** Mocks a single API endpoint. `matcher` is a substring of the request path
 *  (e.g. '/api/auth/login'). Runs `onRequest` (if given) so a test can assert
 *  on the request body/headers. */
export async function mockJson(
  page: Page,
  matcher: string,
  response: JsonMock | ((request: import('@playwright/test').Request) => JsonMock),
) {
  await page.route(`**${matcher}`, (route) => {
    const resolved = typeof response === 'function' ? response(route.request()) : response
    return route.fulfill({
      status: resolved.status ?? 200,
      contentType: 'application/json',
      body: JSON.stringify(resolved.body ?? {}),
    })
  })
}

/** Seeds an authenticated session: sets the gs_token cookie the edge middleware
 *  checks, and localStorage the way login()/setStoredAuth() would, before the
 *  app's own scripts run. Also stubs GET /api/auth/me, which AuthProvider calls
 *  on every mount to (re)validate the stored token. */
export async function loginAs(
  page: Page,
  context: BrowserContext,
  opts: {
    token?: string
    user?: Record<string, unknown>
    passwordExpired?: boolean
    baseURL: string
  },
) {
  const token = opts.token ?? 'e2e-token'
  const user = { name: 'Ada Lovelace', email: 'ada@example.com', roles: [], ...opts.user }
  const url = new URL(opts.baseURL)

  await context.addCookies([
    { name: 'gs_token', value: token, domain: url.hostname, path: '/' },
    ...(opts.passwordExpired
      ? [{ name: 'gs_pwd_expired', value: '1', domain: url.hostname, path: '/' }]
      : []),
  ])

  await page.addInitScript(
    ({ token, user }) => {
      window.localStorage.setItem('gs_token', token)
      window.localStorage.setItem('gs_user', JSON.stringify(user))
    },
    { token, user },
  )

  await stubAllApi(page)
  await mockJson(page, '/api/auth/me', { body: { user: { ...user, password_expired: !!opts.passwordExpired } } })
}
