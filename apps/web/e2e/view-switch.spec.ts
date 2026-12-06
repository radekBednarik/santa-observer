import { expect, readSantaState, test } from './fixtures.ts';
import { giftsShownMatch } from './route.ts';

// Quickstart scenario C (US2, FR-011, SC-003): 2D -> 3D -> 2D keeps the journey state, the info
// panel and follow mode, and each switch completes within 2 s. Mid-leg start (22:27:30) so no
// arrival happens during the test (see live-2d.spec.ts).
test('switching 2D -> 3D -> 2D keeps the journey, the panel and follow mode', async ({
  page,
  setJourneyTime,
}) => {
  await setJourneyTime('2026-12-24T22:27:30.000Z');
  await page.goto('./');
  const map = page.getByTestId('map');
  await expect(page.locator('[data-journey-ready="true"]')).toBeVisible();
  await expect(map).toHaveAttribute('data-view', '2d');

  const panelText = async () => ({
    next: await page.getByTestId('info-next-stop').textContent(),
    stops: await page.getByTestId('info-stops').textContent(),
    follow: await page.getByTestId('follow-button').getAttribute('aria-pressed'),
  });
  const before = await readSantaState(page);
  const panelBefore = await panelText();

  for (const view of ['3d', '2d'] as const) {
    const started = Date.now();
    await page.getByTestId(`view-${view}`).click();
    await expect(map).toHaveAttribute('data-view', view);
    // SC-003's 2 s budget depends on the machine, so it is reported, and enforced only in an
    // opt-in performance run (E2E_PERF=1), not in the deterministic gate (Constitution III).
    const switchMs = Date.now() - started;
    test
      .info()
      .annotations.push({ type: 'switch-ms', description: `${view}: ${String(switchMs)}` });
    if (process.env.E2E_PERF === '1') expect(switchMs).toBeLessThan(2000);
    await expect(page.getByTestId(`view-${view}`)).toHaveAttribute('aria-pressed', 'true');

    const state = await readSantaState(page);
    expect(state.nextStopIndex).toBe(before.nextStopIndex);
    expect(state.stopsVisited).toBe(before.stopsVisited);
    // Gifts keep climbing over land (specs/007): the count only has to follow the journey.
    expect(state.giftsDelivered).toBeGreaterThanOrEqual(before.giftsDelivered);
    await expect.poll(() => giftsShownMatch(page)).toBe(true);
    expect(await panelText()).toEqual(panelBefore);
  }
});
