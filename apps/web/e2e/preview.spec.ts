import { expect, readSantaState, test } from './fixtures.ts';

// Quickstart scenario E (US5, FR-023 to FR-025, SC-009): outside the live window the visitor can
// watch the whole journey at 600x in under 3 minutes, clearly labelled, then return to the
// countdown.
test('plays the whole journey at 600x in under 3 minutes and returns to the countdown', async ({
  page,
  setJourneyTime,
}) => {
  await setJourneyTime('2026-12-01T12:00:00.000Z');
  await page.goto('./');
  await expect(page.getByTestId('countdown')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Watch preview' })).toBeVisible(); // scenario A
  await page.getByTestId('preview-start').click();

  const banner = page.getByTestId('preview-banner');
  await expect(banner).toBeVisible();
  await expect(page.getByTestId('preview-time')).toContainText(/Dec/);
  await page.getByTestId('preview-speed-600').click();
  await expect(page.getByTestId('preview-speed-600')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(async () => (await readSantaState(page)).phase).toBe('in-flight');

  // ~27 h journey / 600 ≈ 162 s: still playing at 150 s, labelled throughout.
  await page.clock.fastForward(150_000);
  await expect(banner).toBeVisible();
  const late = await readSantaState(page);
  expect(['in-flight', 'at-stop']).toContain(late.phase);
  expect(late.stopsVisited).toBeGreaterThan(300);

  // Finished before 180 s of playback: back to the live countdown, banner gone.
  await page.clock.fastForward(25_000);
  await expect(page.getByTestId('countdown')).toBeVisible();
  await expect(banner).toHaveCount(0);
  expect((await readSantaState(page)).phase).toBe('pre-departure');
});

test('offers no preview while the live journey is underway (FR-025)', async ({
  page,
  setJourneyTime,
}) => {
  await setJourneyTime('2026-12-24T22:27:30.000Z');
  await page.goto('./');
  await expect(page.getByTestId('info-panel')).toBeVisible();
  await expect(page.getByTestId('preview-start')).toHaveCount(0);
});
