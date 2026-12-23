// A first visit (specs/007 FR-023): nothing saved yet, so the app opens on the satellite globe,
// following Santa from behind, with the sleigh-bells switch on.
import { expect, test } from './fixtures.ts';

test.use({ firstVisit: true });

test('opens on the satellite 3D globe, following Santa from behind', async ({
  page,
  setJourneyTime,
}) => {
  await setJourneyTime('2026-12-24T22:27:30.000Z');
  await page.goto('./');
  const map = page.getByTestId('map');
  await expect(map).toHaveAttribute('data-journey-ready', 'true');
  await expect(map).toHaveAttribute('data-view', '3d');
  await expect(map).toHaveAttribute('data-basemap', 'satellite');
  await expect(page.getByTestId('view-3d')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('basemap-satellite')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('follow-button')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('chase-button')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('sound-button')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('music-button')).toHaveAttribute('aria-pressed', 'true');

  // A choice made on the first visit is what the next visit starts from.
  await page.getByTestId('basemap-night').click();
  await page.reload();
  await expect(page.getByTestId('map')).toHaveAttribute('data-journey-ready', 'true');
  await expect(page.getByTestId('map')).toHaveAttribute('data-basemap', 'night');
  await expect(page.getByTestId('map')).toHaveAttribute('data-view', '3d');
});
