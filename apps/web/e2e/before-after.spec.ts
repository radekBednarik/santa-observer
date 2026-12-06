import { expect, readSantaState, test } from './fixtures.ts';
import { digits, route } from './route.ts';

const DEPARTURE = Date.parse('2026-12-24T10:00:00.000Z');

/** Parse `Xd hh:mm:ss` or `hh:mm:ss` into seconds. */
function countdownSeconds(text: string | null): number {
  const match = /^(?:(\d+)d )?(\d{2}):(\d{2}):(\d{2})$/.exec(text ?? '');
  if (!match) throw new Error(`unexpected countdown: ${String(text)}`);
  const [, d, h, m, s] = match.map(Number);
  return (d ?? 0) * 86_400 + (h ?? 0) * 3600 + (m ?? 0) * 60 + (s ?? 0);
}

// Quickstart scenario A (US3, FR-017): before departure Santa is at the North Pole with a
// countdown, and live tracking starts on its own when the countdown reaches zero.
test('counts down at the North Pole and starts tracking at departure', async ({
  page,
  setJourneyTime,
}) => {
  await setJourneyTime('2026-12-01T12:00:00.000Z');
  await page.goto('./');
  const countdown = page.getByTestId('countdown');
  await expect(countdown).toBeVisible();
  await expect(page.getByTestId('info-panel')).toHaveCount(0);

  const state = await readSantaState(page);
  expect(state.phase).toBe('pre-departure');
  expect(state.position.lat).toBe(90);
  const shown = countdownSeconds(await page.getByTestId('countdown-time').textContent());
  expect(Math.abs(shown - (DEPARTURE - state.nowUtc) / 1000)).toBeLessThanOrEqual(3);

  // In the 2D home view the map's top edge is at the top of the viewport and Santa's marker (held
  // at 82°N, about 100 px down at zoom 1.4) is at the top centre, not hidden by any control.
  await expect(page.locator('[data-journey-ready="true"]')).toBeVisible();
  const viewport = page.viewportSize() ?? { width: 1280, height: 720 };
  const underSanta = await page.evaluate(
    ({ x, y }) => document.elementFromPoint(x, y)?.className ?? '',
    { x: viewport.width / 2, y: 100 },
  );
  expect(underSanta).toContain('maplibregl-canvas');

  // Jump to just after departure: no reload, live tracking takes over.
  await page.clock.fastForward(DEPARTURE - state.nowUtc + 5_000);
  await expect.poll(async () => (await readSantaState(page)).phase).toBe('in-flight');
  await expect(page.getByTestId('info-panel')).toBeVisible();
  await expect(countdown).toHaveCount(0);
});

// Quickstart scenario D (US3, FR-018): after the journey Santa is home and the summary shows
// every stop visited and the final gift total.
test('shows the final summary after Santa has returned', async ({ page, setJourneyTime }) => {
  await setJourneyTime('2026-12-26T12:00:00.000Z');
  await page.goto('./');
  await expect(page.getByTestId('summary')).toBeVisible();
  await expect(page.getByTestId('info-panel')).toHaveCount(0);

  const state = await readSantaState(page);
  expect(state.phase).toBe('returned');
  expect(state.stopsVisited).toBe(route.stops.length);
  await expect(page.getByTestId('summary-stops')).toContainText(String(route.stops.length));
  // One gift for every person on Earth (specs/007).
  expect(digits(await page.getByTestId('summary-gifts').textContent())).toBe(
    route.worldPopulation.count,
  );
});
