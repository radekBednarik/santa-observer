// Deterministic time for e2e tests (quickstart.md "Validation scenarios").
import { test as base, expect, type Page } from '@playwright/test';
import type { SantaDebugState } from '../src/app/ticker.ts';

export interface SantaFixtures {
  /**
   * Freeze the journey at `iso`: installs Playwright's fake clock in the page (Date, timers,
   * performance) and serves /api/time from the same timeline. Call before `page.goto`.
   */
  setJourneyTime: (iso: string) => Promise<void>;
  /** Wait for the app to publish its state and return it. */
  santaState: () => Promise<SantaDebugState>;
}

export const test = base.extend<SantaFixtures>({
  setJourneyTime: async ({ page }, use) => {
    await use(async (iso) => {
      const start = Date.parse(iso);
      if (Number.isNaN(start)) throw new Error(`Invalid ISO time: ${iso}`);
      const realStart = Date.now();
      await page.route('**/api/time', (route) =>
        route.fulfill({
          contentType: 'application/json',
          headers: { 'cache-control': 'no-store' },
          // Same timeline as the page's fake clock, which keeps running in real time.
          body: JSON.stringify({ serverTimeMs: start + (Date.now() - realStart) }),
        }),
      );
      await page.clock.install({ time: start });
    });
  },
  santaState: async ({ page }, use) => {
    await use(() => readSantaState(page));
  },
});

export async function readSantaState(page: Page): Promise<SantaDebugState> {
  await page.waitForFunction(() => window.__SANTA_STATE__ !== undefined);
  return page.evaluate(() => window.__SANTA_STATE__ as SantaDebugState);
}

export { expect };
