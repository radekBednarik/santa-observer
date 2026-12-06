import { expect, readSantaState, test } from './fixtures.ts';
import { digits, giftsShownMatch, route } from './route.ts';

// Quickstart scenario B (US1, FR-007, FR-013): live 2D tracking on 24 Dec around 22:30 UTC.
// 22:27:30 is mid-leg: the next arrival is minutes away, so page load (with the fake clock
// running) cannot cross it before the assertions run. At exactly 22:30:00 it is only 30 s away.
test('shows the live journey in the info panel and advances at the next arrival', async ({
  page,
  setJourneyTime,
}) => {
  const cspViolations: string[] = [];
  page.on('console', (message) => {
    const text = message.text();
    if (/content security policy|refused to/i.test(text)) cspViolations.push(text);
  });

  await setJourneyTime('2026-12-24T22:27:30.000Z');
  await page.goto('./');
  const panel = page.getByTestId('info-panel');
  await expect(panel).toBeVisible();

  const state = await readSantaState(page);
  expect(state.nextStopIndex).not.toBeNull();
  const next = route.stops[state.nextStopIndex ?? -1];
  if (!next) throw new Error('no next stop');
  const marginSeconds = ((state.nextArrivalUtc ?? state.nowUtc) - state.nowUtc) / 1000;
  expect(marginSeconds).toBeGreaterThan(60);

  await expect(page.getByTestId('info-next-stop')).toContainText(next.name);
  // The map marks the same stop as next (FR-007).
  await expect(page.getByTestId('map')).toHaveAttribute(
    'data-next-stop',
    String(state.nextStopIndex),
  );
  await expect(page.getByTestId('info-stops')).toHaveText(
    `${String(state.stopsVisited)} / ${String(route.stops.length)}`,
  );
  await expect.poll(() => giftsShownMatch(page)).toBe(true);

  const countdown = await page.getByTestId('info-countdown').textContent();
  expect(countdown).toMatch(/^\d{2}:\d{2}:\d{2}$/);
  const [h, m, s] = (countdown ?? '').split(':').map(Number);
  const shownSeconds = (h ?? 0) * 3600 + (m ?? 0) * 60 + (s ?? 0);
  // The panel renders a 1 Hz snapshot (up to 1 s old), floors to whole seconds, and the clock
  // keeps running between reading the state above and reading the text: allow 3 s.
  const expectedSeconds = ((state.nextArrivalUtc ?? state.nowUtc) - state.nowUtc) / 1000;
  expect(Math.abs(shownSeconds - expectedSeconds)).toBeLessThanOrEqual(3);

  // Jump just past the next arrival: that stop is now visited and its gifts are counted.
  await page.clock.fastForward((state.nextArrivalUtc ?? state.nowUtc) - state.nowUtc + 500);
  await expect
    .poll(async () => (await readSantaState(page)).stopsVisited)
    .toBe(state.stopsVisited + 1);
  await expect(page.getByTestId('info-stops')).toHaveText(
    `${String(state.stopsVisited + 1)} / ${String(route.stops.length)}`,
  );
  // At least the stop's gifts more (plus any dropped in flight since, specs/007).
  await expect
    .poll(async () => digits(await page.getByTestId('info-gifts').textContent()))
    .toBeGreaterThanOrEqual(state.giftsDelivered + next.gifts);
  await expect.poll(() => giftsShownMatch(page)).toBe(true);
  await expect(page.getByTestId('info-next-stop')).not.toContainText(next.name);
  await expect(page.getByTestId('map')).toHaveAttribute(
    'data-next-stop',
    String((state.nextStopIndex ?? 0) + 1),
  );

  // The map has loaded by now; nothing it fetched may have violated the CSP.
  await expect(page.locator('.maplibregl-canvas')).toBeVisible();
  expect(cspViolations).toEqual([]);
});
