// Checks of the committed landmark photos (specs/021 FR-001, FR-002, FR-011, FR-012, SC-001).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { isAllowedLicenceTag, type Landmark } from '@santa/core';
import { landmarkPhotos, photoUrl } from './photos.ts';

const DATA = fileURLToPath(new URL('../data/', import.meta.url));
const PHOTO_DIR = `${DATA}photos/`;
const landmarks = JSON.parse(readFileSync(`${DATA}landmarks.json`, 'utf8')) as Landmark[];

describe('landmark photos (real data)', () => {
  it('lists every landmark exactly once, as a photo or as having none', () => {
    const listed = [
      ...landmarkPhotos.photos.map((p) => p.landmark),
      ...landmarkPhotos.none.map((n) => n.landmark),
    ].sort();
    expect(listed).toEqual(landmarks.map((l) => l.id).sort());
  });

  it('shows a photo for at least 55 of the landmarks (SC-001)', () => {
    expect(landmarkPhotos.photos.length).toBeGreaterThanOrEqual(55);
  });

  it('uses only allowlisted public-domain or CC0 licence tags', () => {
    for (const photo of landmarkPhotos.photos) {
      expect(isAllowedLicenceTag(photo.licenceTag), photo.landmark).toBe(true);
    }
  });

  it('ships one 640 x 427 WebP of at most 80 KB per photo, 4 MB in all', async () => {
    let total = 0;
    for (const photo of landmarkPhotos.photos) {
      const file = `${PHOTO_DIR}${photo.landmark}.webp`;
      const size = statSync(file).size;
      expect(size, photo.landmark).toBeLessThanOrEqual(80 * 1024);
      total += size;
      const meta = await sharp(file).metadata();
      expect([meta.format, meta.width, meta.height], photo.landmark).toEqual(['webp', 640, 427]);
    }
    expect(total).toBeLessThanOrEqual(4 * 1024 * 1024);
  });

  it('has no image files without a photo record', () => {
    const expected = landmarkPhotos.photos.map((p) => `${p.landmark}.webp`).sort();
    expect(readdirSync(PHOTO_DIR).sort()).toEqual(expected);
  });

  it('gives a URL for each pictured landmark and none for the others', () => {
    for (const photo of landmarkPhotos.photos) {
      expect(photoUrl(photo.landmark)).toMatch(new RegExp(`/photos/${photo.landmark}\\.webp$`));
    }
    for (const { landmark } of landmarkPhotos.none) expect(photoUrl(landmark)).toBeUndefined();
    expect(photoUrl('no-such-landmark')).toBeUndefined();
  });
});
