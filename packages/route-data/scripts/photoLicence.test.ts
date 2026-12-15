import { describe, expect, it } from 'vitest';
import { classifyLicence, cleanAuthor } from './photoLicence.ts';

describe('classifyLicence', () => {
  it('accepts a CC0 file and returns its tag', () => {
    const templates = ['CC-Layout', 'Cc-zero', 'FlickreviewR', 'Information', 'Location'];
    expect(classifyLicence('CC0', templates)).toBe('Cc-zero');
  });

  it('accepts a public-domain file with a Flickr public-domain mark', () => {
    const templates = [
      'PD-Layout',
      'PD-author-FlickrPDM',
      'PD-author-FlickrPDM/i18n/en',
      'PD-author-FlickrPDM/layout',
      'Information',
    ];
    expect(classifyLicence('Public domain', templates)).toBe('PD-author-FlickrPDM');
  });

  it('accepts U.S. federal government works', () => {
    expect(classifyLicence('Public domain', ['PD-Layout', 'PD-USGov-NPS'])).toBe('PD-USGov-NPS');
  });

  it('refuses a short licence other than Public domain or CC0', () => {
    expect(classifyLicence('CC BY-SA 4.0', ['Cc-by-sa-4.0'])).toBeNull();
    expect(classifyLicence(undefined, ['Cc-zero'])).toBeNull();
  });

  it('refuses country-limited public-domain marks', () => {
    const templates = ['PD-Layout', 'PD-NZ', 'PD-New Zealand', 'PD-US-expired', 'SDC-PD-US'];
    expect(classifyLicence('Public domain', templates)).toBeNull();
  });

  it('refuses a public-domain tag next to a non-public-domain licence', () => {
    expect(classifyLicence('Public domain', ['PD-self', 'Cc-by-sa-4.0'])).toBeNull();
    expect(classifyLicence('Public domain', ['PD-self', 'GFDL'])).toBeNull();
  });

  it('counts PD-Art only together with PD-old-100', () => {
    expect(classifyLicence('Public domain', ['PD-Art', 'PD-old-100'])).toBe('PD-old-100');
    expect(classifyLicence('Public domain', ['PD-Art', 'PD-old-70'])).toBeNull();
    expect(classifyLicence('Public domain', ['PD-Art'])).toBeNull();
  });

  it('refuses a file with no licence template at all', () => {
    expect(classifyLicence('Public domain', ['Information'])).toBeNull();
  });

  it('prefers a CC0 tag when a file carries both CC0 and a public-domain tag', () => {
    expect(classifyLicence('CC0', ['PD-self', 'Cc-zero'])).toBe('Cc-zero');
  });
});

describe('cleanAuthor', () => {
  it('strips tags, decodes entities and collapses whitespace', () => {
    expect(cleanAuthor('<a href="https://x">Muir &amp; Moodie</a>\n  studio')).toBe(
      'Muir & Moodie studio',
    );
  });

  it('limits the result to 120 chars', () => {
    expect(cleanAuthor('x'.repeat(200))).toHaveLength(120);
  });

  it('returns an empty string for missing input', () => {
    expect(cleanAuthor(undefined)).toBe('');
  });
});
