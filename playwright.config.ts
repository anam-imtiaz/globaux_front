import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: 'list',
  // Next dev-mode compiles each route on first hit; with fullyParallel workers
  // all cold-hitting different routes at once, the default 5s assertion timeout
  // is too tight and produces "element not found" flakes under load.
  expect: { timeout: 10_000 },
  use: {
    baseURL: 'http://127.0.0.1:3100',
    trace: 'on-first-retry',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: {
    command: 'npm run dev -- -p 3100',
    url: 'http://127.0.0.1:3100',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    // Empty API base makes every app fetch same-origin (relative), so e2e tests
    // can mock them with page.route without needing to fake CORS response headers
    // for the real cross-origin backend configured in .env.local.
    env: { NEXT_PUBLIC_API_URL: '' },
  },
})
