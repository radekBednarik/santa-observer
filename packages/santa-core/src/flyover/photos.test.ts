import { describe, expect, it } from 'vitest';
import {
  isAllowedLicenceTag,
  LandmarkPhotosValidationError,
  licenceForTag,
  parseLandmarkPhotos,
} from './photos.ts';

function photo(landmark: string, overrides: Record<string, unknown> = {}) {
  return {
    landmark,
    author: 'Jane Doe',
    licence: 'CC0',
    licenceTag: 'Cc-zero',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Example.jpg',
    alt: 'Steep green cliffs above a calm fjord',
    width: 640,
    height: 427,
    ...overrides,
  };
}

function valid(): Record<string, unknown> {
  return {
    version: 1,
    photos: [
      photo('milford-sound'),
      photo('grand-canyon', { licence: 'Public domain', licenceTag: 'PD-USGov-NPS' }),
    ],
    none: [{ landmark: 'mount-erebus', reason: 'No public-domain photo found.' }],
  };
}

function withPhoto(overrides: Record<string, unknown>) {
  return { ...valid(), photos: [photo('milford-sound', overrides)] };
}

describe('parseLandmarkPhotos', () => {
  it('accepts valid data', () => {
    const data = parseLandmarkPhotos(valid());
    expect(data.photos).toHaveLength(2);
    expect(data.none[0]?.landmark).toBe('mount-erebus');
  });

  it.each([
    ['a licence other than Public domain or CC0', { licence: 'CC BY-SA 4.0' }],
    ['a licence tag outside the allowlist', { licenceTag: 'PD-US-expired' }],
    ['a CC0 tag with licence "Public domain"', { licence: 'Public domain' }],
    ['a public-domain tag with licence "CC0"', { licence: 'CC0', licenceTag: 'PD-self' }],
    ['alt shorter than 10 chars', { alt: 'Fjord' }],
    ['alt longer than 140 chars', { alt: 'x'.repeat(141) }],
    ['an empty author', { author: '' }],
    ['an author longer than 120 chars', { author: 'x'.repeat(121) }],
    ['an author containing HTML', { author: '<a href="x">Jane</a>' }],
    ['a source outside Commons file pages', { sourceUrl: 'https://example.com/File:x.jpg' }],
    ['a width other than 640', { width: 800 }],
    ['a height other than 427', { height: 400 }],
  ])('rejects %s', (_, overrides) => {
    expect(() => parseLandmarkPhotos(withPhoto(overrides))).toThrow(LandmarkPhotosValidationError);
  });

  it('rejects a landmark listed twice', () => {
    const data = { ...valid(), none: [{ landmark: 'milford-sound', reason: 'Duplicate.' }] };
    expect(() => parseLandmarkPhotos(data)).toThrow(/duplicate landmark 'milford-sound'/);
  });

  it('rejects an empty reason for a landmark without a photo', () => {
    const data = { ...valid(), none: [{ landmark: 'mount-erebus', reason: '' }] };
    expect(() => parseLandmarkPhotos(data)).toThrow(LandmarkPhotosValidationError);
  });

  it('rejects an unknown version', () => {
    expect(() => parseLandmarkPhotos({ ...valid(), version: 2 })).toThrow(
      LandmarkPhotosValidationError,
    );
  });
});

describe('isAllowedLicenceTag', () => {
  it.each([
    'Cc-zero',
    'CC0',
    'PD-self',
    'PD-author',
    'PD-author-FlickrPDM',
    'PD-USGov',
    'PD-USGov-NPS',
    'PD-USCG',
    'PD-old-100',
  ])('accepts %s', (tag) => {
    expect(isAllowedLicenceTag(tag)).toBe(true);
  });

  it.each([
    'PD-US-expired',
    'PD-Australia',
    'PD-old-70',
    'PD-Art',
    'Cc-by-sa-4.0',
    'PD-USGovernment-ish',
    '',
  ])('rejects %s', (tag) => {
    expect(isAllowedLicenceTag(tag)).toBe(false);
  });

  it('ignores letter case', () => {
    expect(isAllowedLicenceTag('cc-zero')).toBe(true);
    expect(isAllowedLicenceTag('pd-usgov-nasa')).toBe(true);
  });
});

describe('licenceForTag', () => {
  it('maps CC0 tags to "CC0" and public-domain tags to "Public domain"', () => {
    expect(licenceForTag('Cc-zero')).toBe('CC0');
    expect(licenceForTag('CC0')).toBe('CC0');
    expect(licenceForTag('PD-USGov-NASA')).toBe('Public domain');
  });
});
