import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests run against the composed production stack (`docker compose up`), so they
 * exercise Caddy, the real build and the real route (constitution Principle III).
 * Chromium gates merges; set E2E_ALL_BROWSERS=1 to also run Firefox and WebKit before releases.
 */
const allBrowsers = process.env.E2E_ALL_BROWSERS === '1';

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  // WebGL runs in software (SwiftShader) in headless browsers: too many globes at once starve
  // each other and time out, so parallelism is capped.
  // GitHub-hosted runners for private repositories have 2 vCPUs.
  workers: process.env.CI ? 2 : 4,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:8080',
    trace: 'retain-on-failure',
    // For a deployment in HTTPS mode with Caddy's local CA, which test browsers do not trust.
    ignoreHTTPSErrors: process.env.E2E_IGNORE_HTTPS_ERRORS === '1',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        // Software WebGL2 for headless runs (MapLibre 6 requires WebGL2).
        launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
      },
    },
    ...(allBrowsers
      ? [
          { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
          { name: 'webkit', use: { ...devices['Desktop Safari'] } },
        ]
      : []),
  ],
});
