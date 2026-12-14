import { expect, test } from './fixtures.ts';
import { overlaps, tappableStop, topmostAt } from './tappable.ts';

// FR-023/FR-024 during a preview: the banner stays visible but never covers the info panel, the
// stop details (and their close button) or the My location search, on desktop and on phones.
for (const viewport of [
  { width: 1280, height: 800 },
  { width: 1024, height: 768 },
  { width: 640, height: 800 },
  { width: 721, height: 800 },
  { width: 743, height: 800 },
  { width: 360, height: 740 },
  { width: 740, height: 360 },
]) {
  test(`the preview banner covers no panel at ${String(viewport.width)}x${String(viewport.height)}`, async ({
    page,
    setJourneyTime,
  }) => {
    await page.setViewportSize(viewport);
    await setJourneyTime('2026-12-01T12:00:00.000Z');
    await page.goto('./');
    await expect(page.locator('[data-journey-ready="true"]')).toBeVisible();
    await page.getByTestId('preview-start').click();
    // 1.75 simulated hours into the journey, then pause so Santa (and the camera) stand still.
    // At 1 h Santa nears Wellington with no other stop on screen, and the taller info panel
    // (speed and altitude, specs/017) leaves that one too close to its edge to tap; at 1.5 h
    // the "Flying over" row (specs/020) leaves no stop clear of the panel on a 360x740 phone.
    await page.clock.fastForward(105_000);
    await page.getByTestId('preview-pause').click();
    await expect(page.getByTestId('preview-pause')).toHaveText('Resume');

    const banner = page.getByTestId('preview-banner');
    const info = page.getByTestId('info-panel');
    await expect(info).toBeVisible();
    const bannerBox = await banner.boundingBox();
    const infoBox = await info.boundingBox();
    if (!bannerBox || !infoBox) throw new Error('banner or info panel missing');
    expect(overlaps(bannerBox, infoBox)).toBe(false);
    expect(bannerBox.x).toBeGreaterThanOrEqual(0);
    expect(bannerBox.x + bannerBox.width).toBeLessThanOrEqual(viewport.width);

    // Stop details: readable and closable.
    const point = await tappableStop(page, viewport);
    await page.mouse.click(point.x, point.y);
    const details = page.getByTestId('stop-details');
    await expect(details).toBeVisible();
    const heading = await details.getByRole('heading').boundingBox();
    if (!heading) throw new Error('no stop heading');
    // Sample the start of the title: the banner would cover it from the left.
    expect(await topmostAt(page, { ...heading, width: 4 })).toBe('stop-details');
    const close = details.getByRole('button', { name: /close stop details/i });
    const closeBox = await close.boundingBox();
    if (!closeBox) throw new Error('no close button');
    expect(await topmostAt(page, closeBox)).toBe('Close stop details');
    await close.click();
    await expect(details).toHaveCount(0);

    // My location: the search field is reachable.
    await page.getByTestId('my-location-open').click();
    const search = await page.getByTestId('area-search').boundingBox();
    if (!search) throw new Error('no search field');
    expect(await topmostAt(page, search)).toBe('area-search');
  });
}
