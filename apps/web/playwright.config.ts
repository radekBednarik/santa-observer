import { availableParallelism } from 'node:os';
import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests run against the composed production stack (`docker compose up`), so they
 * exercise Nginx, the real build and the real route (constitution Principle III).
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
  // One per four CPUs, at most 4, and a single worker on CI runners (2 to 4 vCPUs, which also run
  // the stack).
  workers: process.env.CI ? 1 : Math.max(1, Math.min(4, Math.floor(availableParallelism() / 4))),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    // The app URL, prefix included and ending with "/" (specs/002-subpath-deployment): specs
    // navigate and request relative to it ('./', 'api/time').
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:8080/santa/',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        // A quarter of the pixels to draw in software, in the same layout. Specs that measure single
        // pixels set 1.
        deviceScaleFactor: 0.5,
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
