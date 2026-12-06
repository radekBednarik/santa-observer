// The committed route, for comparing what the UI shows with the data it is built from.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { getJourneyState, parseRoute, type Route } from '@santa/core';

export interface E2EStop {
  id: string;
  name: string;
  gifts: number;
  lat: number;
  lon: number;
}

const raw: unknown = JSON.parse(
  readFileSync(join(import.meta.dirname, '../../../packages/route-data/data/route.json'), 'utf8'),
);

export const route = raw as { stops: E2EStop[]; worldPopulation: { count: number } };

/** The same route, validated, for computing expected journey states. */
export const journeyRoute: Route = parseRoute(raw);

/** Digits only, so locale-specific thousands separators do not matter. */
export const digits = (text: string | null) => Number((text ?? '').replace(/\D/g, ''));

/**
 * Whether the gift figure shown in `testId` matches the journey at the page's current instant.
 * Over land the count climbs every second (specs/007) and the panel renders a snapshot that is
 * up to a second old, so the shown value must lie between the counts 2 s before and 0.2 s after
 * the instant of the latest state. Use with `expect.poll(...).toBe(true)`.
 */
export async function giftsShownMatch(page: Page, testId = 'info-gifts'): Promise<boolean> {
  const shown = digits(await page.getByTestId(testId).textContent());
  const state = await page.evaluate(() => window.__SANTA_STATE__);
  if (!state) return false;
  const at = (t: number) => getJourneyState(journeyRoute, state.year, t).giftsDelivered;
  return shown >= at(state.nowUtc - 2000) && shown <= at(state.nowUtc + 200);
}
