import { defineConfig, devices } from '@playwright/test'

// The suite runs against an ALREADY RUNNING UI and API (no `webServer` here):
// start both first, as described in README.md.
export default defineConfig({
  testDir: './tests',
  // All tests share one warehouse database, so they run one at a time.
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: true,
  timeout: 30_000,
  reporter: [
    ['list'],
    // Full JSON report (passes and failures alike).
    ['json', { outputFile: process.env.PLAYWRIGHT_JSON_OUTPUT_FILE || 'playwright-report/results.json' }],
  ],
  use: {
    baseURL: process.env.UI_BASE_URL || process.env.BASE_URL || 'http://127.0.0.1:5173',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
})
