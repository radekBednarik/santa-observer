import { expect, test } from './fixtures.ts';

// Quickstart scenario F (US4, FR-026 to FR-029). 22:27:30 UTC: Prague (UTC+1) is still to come.
test.describe('My location', () => {
  // Pin the viewer's zone and locale so the ETA text is exact (Prague arrives 23:34:37 UTC).
  test.use({ timezoneId: 'Europe/Prague', locale: 'en-US' });

  test.beforeEach(async ({ page, setJourneyTime }) => {
    await setJourneyTime('2026-12-24T22:27:30.000Z');
    await page.goto('./');
    await expect(page.getByTestId('info-panel')).toBeVisible();
    await page.getByTestId('my-location-open').click();
  });

  test('searching "Prag" and choosing Prague shows the ETA and a live distance', async ({
    page,
  }) => {
    await page.getByTestId('area-search').fill('Prag');
    await page.getByRole('option', { name: /Prague, Czechia/ }).click();
    await expect(page.getByTestId('area-eta')).toBeVisible();
    await expect(page.getByTestId('area-eta')).toHaveText('Santa arrives Dec 25, 12:34 AM');
    const distance = page.getByTestId('area-distance');
    await expect(distance).toContainText(/\d[\d,.\s]* km/);
    const first = await distance.textContent();
    await page.clock.fastForward(60_000);
    await expect.poll(async () => distance.textContent()).not.toBe(first);
  });

  test('using the browser location near Prague selects Prague', async ({ page, context }) => {
    await context.grantPermissions(['geolocation']);
    await context.setGeolocation({ latitude: 50.1, longitude: 14.5 });
    await page.getByTestId('area-geolocate').click();
    await expect(page.getByTestId('area-nearest')).toContainText('Prague');
    await expect(page.getByTestId('area-eta')).toBeVisible();
  });

  test('a denied location shows a friendly message and search still works', async ({
    page,
    context,
  }) => {
    await context.clearPermissions();
    await page.evaluate(() => {
      // Deterministic denial regardless of the browser's prompt behaviour.
      navigator.geolocation.getCurrentPosition = (_ok, fail) => {
        fail?.({
          code: 1,
          PERMISSION_DENIED: 1,
          POSITION_UNAVAILABLE: 2,
          TIMEOUT: 3,
          message: 'denied',
        });
      };
    });
    await page.getByTestId('area-geolocate').click();
    await expect(page.getByTestId('area-message')).toBeVisible();
    await page.getByTestId('area-search').fill('Prag');
    await expect(page.getByRole('option', { name: /Prague, Czechia/ })).toBeVisible();
  });
});
