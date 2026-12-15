import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseLandmarkPhotos } from '@santa/core';
import { expect, test } from './fixtures.ts';
import { flightNearLonelyLandmark, openLandmarkCard } from './landmarks.ts';

// specs/021 quickstart: the landmark card's photo, its credit, About's list and the fallback.
const photos = parseLandmarkPhotos(
  JSON.parse(
    readFileSync(
      join(import.meta.dirname, '../../../packages/route-data/data/landmark-photos.json'),
      'utf8',
    ),
  ),
);
const pictured = new Set(photos.photos.map((p) => p.landmark));
const target = flightNearLonelyLandmark((id) => pictured.has(id));
const record = photos.photos.find((p) => p.landmark === target.id);

test('the landmark card shows its photo above the name, credited (US1, US2)', async ({
  page,
  setJourneyTime,
}) => {
  await setJourneyTime(new Date(target.t).toISOString());
  await page.goto('./');
  const card = await openLandmarkCard(page, target);

  const img = card.getByTestId('landmark-photo').getByRole('img');
  await expect(img).toHaveAttribute('alt', record?.alt ?? '');
  // Loaded, full size, from the app's own site (FR-005).
  await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBe(640);
  const src = await img.evaluate((el: HTMLImageElement) => el.currentSrc);
  expect(new URL(src).origin).toBe(new URL(page.url()).origin);

  // A 3:2 banner, as wide as the card inside its border, above the name.
  const [imgBox, cardInner, nameBox] = await Promise.all([
    img.boundingBox(),
    card.evaluate((el) => el.clientWidth),
    card.getByRole('heading').boundingBox(),
  ]);
  if (!imgBox || !nameBox) throw new Error('no layout');
  expect(Math.abs(imgBox.width - cardInner)).toBeLessThan(1);
  expect(imgBox.width / imgBox.height).toBeCloseTo(1.5, 1);
  expect(imgBox.y + imgBox.height).toBeLessThanOrEqual(nameBox.y);

  const credit = card.getByTestId('landmark-photo-credit');
  await expect(credit).toContainText(new RegExp(`^Photo: .+ · (Public domain|CC0)`));
  await expect(credit).toHaveAttribute('href', /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
  await expect(credit).toHaveAttribute('target', '_blank');

  // The close button stays usable over the photo (FR-014).
  await card.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByTestId('landmark-card')).toHaveCount(0);

  // About lists every photo's credit (FR-009).
  await page.getByTestId('about-open').click();
  await expect(page.getByTestId('photo-credits').getByRole('listitem')).toHaveCount(
    photos.photos.length,
  );
});

test('a photo that cannot load leaves the card as before (US3)', async ({
  page,
  setJourneyTime,
}) => {
  await page.route('**/*.webp', (route) => route.abort());
  await setJourneyTime(new Date(target.t).toISOString());
  await page.goto('./');
  const card = await openLandmarkCard(page, target);
  await expect(card.getByTestId('landmark-photo')).toHaveCount(0);
  await expect(card.getByTestId('landmark-photo-credit')).toHaveCount(0);
  await expect(card.getByRole('heading')).toHaveText(target.name);
  await expect(card.getByTestId('landmark-fact')).toBeVisible();
});
