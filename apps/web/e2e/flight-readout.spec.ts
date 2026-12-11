import { departFromStopUtc, getJourneyState, pitStopOnLeg } from '@santa/core';
import { expect, readSantaState, test } from './fixtures.ts';
import { digits, journeyRoute } from './route.ts';

// specs/017 quickstart A and B: the summary panel shows the gift-bringer's speed and altitude.
const Y = 2026;

/** Mid-leg of the first leg after stop 100 that flies at least 20 minutes without a pit stop. */
function cruiseInstant(): number {
  for (let k = 101; k < journeyRoute.stops.length; k++) {
    const start = departFromStopUtc(journeyRoute, Y, k - 1);
    const end = getJourneyState(journeyRoute, Y, start + 1).nextArrivalUtc ?? start;
    if (end - start >= 20 * 60_000 && !pitStopOnLeg(journeyRoute, k)) {
      return start + (end - start) / 2;
    }
  }
  throw new Error('no long leg in the route');
}

test('shows the cruise speed and altitude in flight, and zero while delivering', async ({
  page,
  setJourneyTime,
}) => {
  await setJourneyTime(new Date(cruiseInstant()).toISOString());
  await page.goto('./');
  await expect(page.getByTestId('info-panel')).toBeVisible();

  const state = await readSantaState(page);
  expect(state.phase).toBe('in-flight');
  expect(state.flight.speedKmh).toBeGreaterThan(0);
  // Cruise holds for minutes around the instant: the shown value is the rounded readout,
  // within a 10 km/h rounding step (an air drop could only lower it).
  await expect
    .poll(async () => digits(await page.getByTestId('info-speed').textContent()))
    .toBeGreaterThan(0);
  const shownSpeed = digits(await page.getByTestId('info-speed').textContent());
  expect(shownSpeed).toBeLessThanOrEqual(state.flight.speedKmh + 10);
  await expect(page.getByTestId('info-speed')).toContainText('km/h');
  expect(digits(await page.getByTestId('info-altitude').textContent())).toBeGreaterThan(0);
  await expect(page.getByTestId('info-altitude')).toHaveText(/ m$/);

  // Just after the next arrival the gift-bringer is parked at the stop for 20 s.
  await page.clock.fastForward((state.nextArrivalUtc ?? state.nowUtc) - state.nowUtc + 1000);
  await expect(page.getByTestId('info-speed')).toHaveText('0 km/h');
  await expect(page.getByTestId('info-altitude')).toHaveText('0 m');
});
