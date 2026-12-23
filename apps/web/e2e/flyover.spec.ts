import { createFlyoverIndex, departFromStopUtc, flyoverText, getJourneyState } from '@santa/core';
import { expect, readSantaState, test } from './fixtures.ts';
import { flightNearLonelyLandmark, geo, openLandmarkCard, places, wheelTo } from './landmarks.ts';
import { journeyRoute } from './route.ts';

// specs/020 quickstart A-D. The suite stubs the basemap's glyphs with empty ranges, so names that
// are text only are not drawn here; the landmark pictures are (their text is optional). The far
// tier's continent and ocean names are checked by the unit tests of the layer plan and visually.
const Y = 2026;
const index = createFlyoverIndex(places);
const continentOf = new Map(
  places.areas.filter((a) => a.kind === 'country').map((a) => [a.name, a.continent]),
);

/** Whether a readout names land in `continent` ("France · Europe" or "Alps · Austria"). */
const overLandIn = (text: string, continent: string) => {
  const [first = '', second = ''] = text.split(' · ');
  return (
    second === continent ||
    continentOf.get(second) === continent ||
    continentOf.get(first) === continent
  );
};

/** 40 s into the first leg after stop 60 that flies over land in `continent` (legs last minutes). */
function flightOver(continent: string): number {
  for (let k = 61; k < journeyRoute.stops.length; k++) {
    const t = departFromStopUtc(journeyRoute, Y, k - 1) + 40_000;
    const state = getJourneyState(journeyRoute, Y, t);
    if (state.phase !== 'in-flight' || state.flight.altitudeM <= 0) continue;
    if ((state.nextArrivalUtc ?? 0) - t < 40_000) continue;
    if (overLandIn(flyoverText(index, state.position), continent)) return t;
  }
  throw new Error(`no flight over ${continent}`);
}

/** The readout as the panel computes it: on the position rounded to 0.01°. */
const expectedAt = (lon: number, lat: number) =>
  flyoverText(index, { lon: Math.round(lon * 100) / 100, lat: Math.round(lat * 100) / 100 });

test('the panel names what lies below in flight and hides it on the ground', async ({
  page,
  setJourneyTime,
}) => {
  await setJourneyTime(new Date(flightOver('Europe')).toISOString());
  await page.goto('./');
  const row = page.getByTestId('info-flyover');
  await expect(row).toBeVisible();
  expect(overLandIn((await row.textContent()) ?? '', 'Europe')).toBe(true);
  // The panel's snapshot is at most a second old: it matches the state within a few tries.
  await expect
    .poll(async () => {
      const state = await readSantaState(page);
      const text = await row.textContent();
      return text === expectedAt(state.position.lon, state.position.lat);
    })
    .toBe(true);

  const state = await readSantaState(page);
  await page.clock.fastForward((state.nextArrivalUtc ?? state.nowUtc) - state.nowUtc + 1000);
  await expect(page.getByTestId('info-speed')).toHaveText('0 km/h');
  await expect(row).toHaveCount(0);
  // Its place stays, unseen, so the panel keeps its height.
  await expect(page.locator('.info-fact-placeholder')).toBeHidden();
});

/** Roughly, by position: enough to choose a landmark with named regions around it. */
const inEurope = (id: string) => {
  const [lon, lat] = places.landmarks.find((l) => l.id === id)?.at ?? [0, 0];
  return lon > -10 && lon < 30 && lat > 36 && lat < 60;
};

for (const view of ['3d', '2d'] as const) {
  test(`landmarks appear from the middle height and not from far out (${view})`, async ({
    page,
    setJourneyTime,
  }) => {
    test.slow();
    // CI draws the map in software: a small window and long wheel steps keep this to seconds. So
    // that the small window shows a landmark, he flies past one in Europe.
    await page.setViewportSize({ width: 640, height: 480 });
    await setJourneyTime(new Date(flightNearLonelyLandmark(inEurope).t).toISOString());
    await page.goto('./');
    await expect(page.locator('[data-journey-ready="true"]')).toBeVisible();
    if (view === '3d') {
      await page.getByTestId('view-3d').click();
      await expect(page.getByTestId('map')).toHaveAttribute('data-view', '3d');
    }
    await expect(page.locator('[data-places="ready"]')).toBeVisible();
    const layers = await page.evaluate(() => window.__SANTA_GEO__?.layers ?? []);
    expect(layers).toEqual([
      'geo-landmark',
      'geo-river-label',
      'geo-region-label',
      'geo-continent-label',
      'geo-ocean-label',
    ]);

    await wheelTo(page, 5.6, 'in', undefined, 600);
    await expect
      .poll(async () => (await geo(page)).filter((f) => f.layer === 'geo-landmark').length)
      .toBeGreaterThan(0);

    // Far out: on the globe following stops at zoom 4 (the tilted follow view, which already
    // names the middle tier), so let go of the gift-bringer first.
    if (view === '3d') await page.getByTestId('follow-button').click();
    await wheelTo(page, 3.2, 'out', undefined, 900);
    await expect
      .poll(async () =>
        (await geo(page)).filter(
          (f) => f.layer === 'geo-landmark' || f.layer === 'geo-region-label',
        ),
      )
      .toEqual([]);
  });
}

test('tapping a landmark opens its fact card, following stays on, Escape closes it', async ({
  page,
  setJourneyTime,
}) => {
  const target = flightNearLonelyLandmark();
  await setJourneyTime(new Date(target.t).toISOString());
  await page.goto('./');
  await openLandmarkCard(page, target);

  const landmark = places.landmarks.find((l) => l.id === target.id);
  await expect(page.getByTestId('landmark-country')).toHaveText(landmark?.country ?? '');
  await expect(page.getByTestId('landmark-fact')).toHaveText(landmark?.fact ?? '');
  await expect(page.getByTestId('follow-button')).toHaveAttribute('aria-pressed', 'true');

  await page.keyboard.press('Escape');
  await expect(page.getByTestId('landmark-card')).toHaveCount(0);
});
