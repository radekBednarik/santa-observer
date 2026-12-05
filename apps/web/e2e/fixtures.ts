// Deterministic time for e2e tests (quickstart.md "Validation scenarios").
import { test as base, expect, type Page } from '@playwright/test';
import type { SantaDebugState } from '../src/app/ticker.ts';

export interface SantaFixtures {
  /**
   * Start the journey clock at `iso`: installs Playwright's fake clock in the page (Date,
   * timers, performance; time keeps flowing) and answers /api/time with the page's own fake
   * time, so server time and page time stay identical, also after `page.clock.fastForward`.
   * Call before `page.goto`.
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
      await page.route('**/api/time', async (route) => {
        const serverTimeMs = await page.evaluate(() => Date.now());
        await route.fulfill({
          contentType: 'application/json',
          headers: { 'cache-control': 'no-store' },
          body: JSON.stringify({ serverTimeMs }),
        });
      });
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
