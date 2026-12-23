import type { Page } from '@playwright/test';
import { readSantaState } from './fixtures.ts';
import { screenPoint } from './mercator.ts';
import { route } from './route.ts';

type Box = { x: number; y: number; width: number; height: number };

/** Overlays that cover the map: a stop under any of them cannot be tapped. */
const OVERLAYS = [
  '.info-panel',
  '.notice',
  '.preview-banner',
  '.follow-button',
  '.chase-button',
  '.sound-button:not(.music-button)',
  '.music-button',
  '.compass-button',
  '.view-toggle',
  '.my-location',
  '.stop-details',
];

export function overlaps(a: Box, b: Box): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

/** Topmost element's test id (or aria-label) at the centre of a box. */
export async function topmostAt(page: Page, box: Box): Promise<string | null | undefined> {
  return page.evaluate(
    ({ x, y }) => {
      const element = document.elementFromPoint(x, y);
      return (
        element?.getAttribute('aria-label') ??
        element?.closest('[data-testid]')?.getAttribute('data-testid')
      );
    },
    { x: box.x + box.width / 2, y: box.y + box.height / 2 },
  );
}

/**
 * Screen point of a stop that is visible and tappable, assuming the camera follows Santa at the
 * initial zoom (1.4): not under any overlay, closest to the centre.
 */
export async function tappableStop(page: Page, viewport: { width: number; height: number }) {
  // The place names (specs/020) add a panel row once loaded: measure the overlays after that.
  await page.locator('[data-places="ready"]').waitFor();
  const state = await readSantaState(page);
  const blockers: Box[] = [];
  for (const selector of OVERLAYS) {
    for (const element of await page.locator(selector).all()) {
      const box = await element.boundingBox();
      if (box) blockers.push(box);
    }
  }
  const margin = 16;
  const blocked = (p: { x: number; y: number }) =>
    blockers.some((b) =>
      overlaps({ x: p.x - margin, y: p.y - margin, width: 2 * margin, height: 2 * margin }, b),
    );
  const point = route.stops
    .map((stop) => screenPoint(stop, state.position, 1.4, viewport))
    .filter(
      (p) =>
        p.x > margin &&
        p.x < viewport.width - margin &&
        p.y > margin &&
        p.y < viewport.height - margin &&
        !blocked(p),
    )
    .sort(
      (a, b) =>
        Math.hypot(a.x - viewport.width / 2, a.y - viewport.height / 2) -
        Math.hypot(b.x - viewport.width / 2, b.y - viewport.height / 2),
    )[0];
  if (!point) throw new Error('no tappable stop in the free map area');
  return point;
}
