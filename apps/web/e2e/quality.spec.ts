import { expect, test } from './fixtures.ts';

// T074: visitors who prefer reduced motion get the lighter rendering (no globe atmosphere,
// coarser path); others start in full quality.
test('reduced motion switches the map to low quality', async ({ page, setJourneyTime }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await setJourneyTime('2026-12-24T22:27:30.000Z');
  await page.goto('./');
  const map = page.getByTestId('map');
  await expect(map).toHaveAttribute('data-journey-ready', 'true');
  await expect(map).toHaveAttribute('data-quality', 'low');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(map).toHaveAttribute('data-quality', 'high');
});

test.describe('on a 3x screen', () => {
  test.use({ deviceScaleFactor: 3 });

  test('low quality renders at most 1.5x, high quality at the device ratio', async ({
    page,
    setJourneyTime,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await setJourneyTime('2026-12-24T22:27:30.000Z');
    await page.goto('./');
    const map = page.getByTestId('map');
    await expect(map).toHaveAttribute('data-quality', 'low');
    const ratio = () =>
      page.evaluate(() => {
        const canvas = document.querySelector<HTMLCanvasElement>('.maplibregl-canvas');
        return canvas ? canvas.width / canvas.clientWidth : 0;
      });
    await expect.poll(ratio).toBeCloseTo(1.5, 1);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await expect(map).toHaveAttribute('data-quality', 'high');
    await expect.poll(ratio).toBeCloseTo(3, 1);
  });
});
