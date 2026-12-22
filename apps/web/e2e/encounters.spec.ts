import { bringerRoute, ENCOUNTER_KINDS, encounterTimes, type EncounterKind } from '@santa/core';
import type { Page } from '@playwright/test';
import { expect, readSantaState, test } from './fixtures.ts';
import { journeyRoute } from './route.ts';

// specs/024-funny-encounters (contracts/encounters.md, quickstart.md): fixed journey instants
// inside encounters, read through the shared state, the panel and the views' frame info. No
// timing-based checks (Constitution III).

const Y = 2026;
const times = encounterTimes(journeyRoute, Y);
const list = journeyRoute.encounters!;
const firstOf = (kind: EncounterKind) => list.findIndex((e) => e.kind === kind);
/** Twenty seconds into an encounter's act (arrive takes 30 s). */
const inAct = (index: number, route = journeyRoute) =>
  new Date(encounterTimes(route, Y)[index]!.startUtc + 50_000).toISOString();
const AFTER = '2026-12-25T14:00:00.000Z';

test.describe('funny encounters', () => {
  test.use({ viewport: { width: 960, height: 600 } });
  test.slow();

  test('every kind happens at least once, the same for everyone (US2)', () => {
    expect(new Set(list.map((e) => e.kind))).toEqual(new Set(ENCOUNTER_KINDS));
    expect(list.length).toBeGreaterThanOrEqual(11);
    for (let i = 1; i < list.length; i++) expect(list[i]!.kind).not.toBe(list[i - 1]!.kind);
  });

  for (const kind of ENCOUNTER_KINDS) {
    const index = firstOf(kind);

    test(`${kind} in 2D: the icon beside the gift-bringer and the caption`, async ({
      page,
      setJourneyTime,
    }) => {
      await setJourneyTime(inAct(index));
      await page.goto('./');
      const map = page.getByTestId('map');
      await expect(map).toHaveAttribute('data-journey-ready', 'true');
      const state = await readSantaState(page);
      expect(state.encounter.current).toMatchObject({ index, kind, phase: 'act' });
      await expect(map).toHaveAttribute('data-encounter-overlay', `encounter-${kind}`);
      await expect(page.getByTestId('info-encounter')).toBeVisible();
      expect(await page.evaluate(() => window.__SANTA_ENCOUNTER__)).toEqual({ kind, shown: true });
    });

    test(`${kind} on the globe: the figures fly beside the team`, async ({
      page,
      setJourneyTime,
    }) => {
      await setJourneyTime(inAct(index));
      await page.goto('./');
      const map = page.getByTestId('map');
      await expect(map).toHaveAttribute('data-journey-ready', 'true');
      await page.getByTestId('view-3d').click();
      await expect(map).toHaveAttribute('data-santa-model-shown', 'true');
      await page.waitForFunction(
        (k) => window.__SANTA_ENCOUNTER__?.kind === k && window.__SANTA_ENCOUNTER__.shown,
        kind,
      );
    });
  }

  test('nothing is shown between encounters', async ({ page, setJourneyTime }) => {
    await setJourneyTime(new Date(times[0]!.endUtc + 60_000).toISOString());
    await page.goto('./');
    const map = page.getByTestId('map');
    await expect(map).toHaveAttribute('data-journey-ready', 'true');
    await expect(map).toHaveAttribute('data-encounter-overlay', '');
    await expect(page.getByTestId('info-encounter')).toHaveCount(0);
  });

  test('following on the globe takes a closer look (US6)', async ({ page, setJourneyTime }) => {
    // Early in the arrival, so the close-up has the whole encounter to ease in.
    await setJourneyTime(new Date(times[firstOf('jets')]!.startUtc + 2_000).toISOString());
    await page.goto('./');
    const map = page.getByTestId('map');
    await expect(map).toHaveAttribute('data-journey-ready', 'true');
    await page.getByTestId('view-3d').click();
    await expect(map).toHaveAttribute('data-santa-model-shown', 'true');
    await page.waitForFunction(
      () => (window.__SANTA_MAP_ZOOM__ ?? 0) >= 4.9 && window.__SANTA_MODEL__?.closeUp === 1,
    );
    // The gift-bringer is the subject (specs/025 SC-001): it was capped at a fifth of 600 px.
    const size = () => page.evaluate(() => window.__SANTA_MODEL__?.sizePx ?? 0);
    expect(await size()).toBeGreaterThan(0.34 * 600);
    // Zooming by hand keeps it enlarged and leaves the zoom to the visitor (FR-006).
    await page.mouse.move(620, 400);
    await page.mouse.wheel(0, -200);
    await page.waitForFunction(() => (window.__SANTA_MAP_ZOOM__ ?? 0) > 5.05);
    expect(await page.evaluate(() => window.__SANTA_MODEL__?.closeUp)).toBe(1);
    expect(await size()).toBeGreaterThan(0.34 * 600);
    // Turning following off gives the usual size back.
    await page.getByRole('button', { name: /^Follow/ }).click();
    await page.waitForFunction(() => window.__SANTA_MODEL__?.closeUp === 0);
    expect(await size()).toBeLessThanOrEqual(600 / 5);
  });

  test('Ježíšek meets a see-through Santa through a portal (US3)', async ({
    page,
    setJourneyTime,
  }) => {
    const index = firstOf('parallel');
    await setJourneyTime(inAct(index, bringerRoute(journeyRoute, 'jezisek')));
    await page.goto('./');
    const map = page.getByTestId('map');
    await expect(map).toHaveAttribute('data-journey-ready', 'true');
    await page.getByTestId('bringer-jezisek').click();
    await expect(page.getByTestId('info-encounter')).toContainText('Santa');
    await page.getByTestId('view-3d').click();
    await expect(map).toHaveAttribute('data-santa-model-shown', 'true');
    await page.waitForFunction(
      () => window.__SANTA_ENCOUNTER__?.kind === 'parallel' && window.__SANTA_ENCOUNTER__.shown,
    );
  });

  test('the mystery countdown, the counter and the log (US5)', async ({ page, setJourneyTime }) => {
    await setJourneyTime(new Date(times[2]!.endUtc + 60_000).toISOString());
    await page.goto('./');
    await expect(page.getByTestId('map')).toHaveAttribute('data-journey-ready', 'true');
    const fact = page.getByTestId('info-encounters');
    await expect(fact).toContainText(/^3 · next in \d+:\d\d:\d\d$/);
    await fact.click();
    const dialog = page.getByTestId('encounters-dialog');
    await expect(dialog).toBeVisible();
    const items = dialog.getByTestId('encounter-log-item');
    await expect(items).toHaveCount(3);
    await expect(items.first()).toContainText(list[2]!.place);
  });

  test('the summary counts every encounter', async ({ page, setJourneyTime }) => {
    await setJourneyTime(AFTER);
    await page.goto('./');
    await expect(page.getByTestId('summary-encounters')).toHaveText(String(list.length));
  });
});

/** Rows of the info panel's fact grid (its resolved row tracks). */
const factRows = (page: Page) =>
  page.evaluate(() => {
    const grid = document.querySelector('[data-testid="info-panel"] .info-facts');
    return grid ? getComputedStyle(grid).gridTemplateRows.split(' ').length : 0;
  });

// SC-006 / FR-016: the "Encounters" fact does not make the panel taller than before (nine facts:
// five rows in two columns; three rows in the wide layouts, where it shares the mugs' cell).
for (const { viewport, rows } of [
  { viewport: { width: 1280, height: 900 }, rows: 5 },
  { viewport: { width: 960, height: 600 }, rows: 3 },
  { viewport: { width: 360, height: 740 }, rows: 5 },
  { viewport: { width: 740, height: 360 }, rows: 3 },
]) {
  test.describe(`panel at ${String(viewport.width)}x${String(viewport.height)}`, () => {
    test.use({ viewport });
    test('keeps its rows with the Encounters fact', async ({ page, setJourneyTime }) => {
      // In flight with a refreshment and an encounter still to come: all ten facts shown.
      await setJourneyTime(new Date(times[1]!.endUtc + 60_000).toISOString());
      await page.goto('./');
      await expect(page.getByTestId('info-encounters')).toBeVisible();
      await expect(page.getByTestId('info-next-refreshment')).toBeVisible();
      expect(await factRows(page)).toBe(rows);
    });
  });
}
