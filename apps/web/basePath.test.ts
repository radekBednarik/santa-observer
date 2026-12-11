import { describe, expect, it } from 'vitest';
import { DEFAULT_BASE_PATH, resolveBasePath } from './basePath.ts';

describe('resolveBasePath', () => {
  it('defaults to /santa/ when unset or empty', () => {
    expect(DEFAULT_BASE_PATH).toBe('/santa');
    expect(resolveBasePath(undefined)).toBe('/santa/');
    expect(resolveBasePath('')).toBe('/santa/');
  });

  it.each([
    ['/santa', '/santa/'],
    ['/xmas', '/xmas/'],
    ['/a-b_c/d1', '/a-b_c/d1/'],
    ['/0', '/0/'],
    // The site root: the Cloudflare build (specs/018-cloudflare-workers).
    ['/', '/'],
  ])('accepts %s as %s', (raw, base) => {
    expect(resolveBasePath(raw)).toBe(base);
  });

  it.each([
    'santa',
    '/santa/',
    '//',
    '/Santa',
    '/a b',
    '/a//b',
    '/..',
    '/a.b',
    '/a?b',
    ' /santa',
    '/santa\n',
  ])('rejects %j with a message naming BASE_PATH', (raw) => {
    expect(() => resolveBasePath(raw)).toThrow(Error);
    try {
      resolveBasePath(raw);
    } catch (error) {
      const message = (error as Error).message;
      expect(message).toContain('BASE_PATH');
      expect(message).toContain(JSON.stringify(raw));
      expect(message).toContain('BASE_PATH=/santa');
      expect(message).toContain('"/" alone for the site root');
    }
  });
});
