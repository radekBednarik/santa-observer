import { describe, expect, it } from 'vitest';
import stars from './stars.json';
import { NAMED_STARS, findNamedStar, parseCatalogue } from './catalogue.ts';

const RAD = Math.PI / 180;
/** A small valid file: four copies of a quadruple are still too few stars, so tests pad it. */
const file = (quads: number[][], extra: Record<string, unknown> = {}) => ({
  version: 1,
  source: 'BSC5',
  stars: quads.flat(),
  ...extra,
});
const padded = (first: number[]) =>
  file([first, ...Array.from({ length: 4_000 }, (_, i) => [i * 9, 0, 550, 60])]);

describe('parseCatalogue', () => {
  it('reads the shipped catalogue', () => {
    const catalogue = parseCatalogue(stars);
    expect(catalogue.count).toBeGreaterThan(5_000);
    expect(catalogue.direction).toHaveLength(catalogue.count * 3);
    expect(catalogue.vmag[0]).toBeCloseTo(-1.46, 2);
  });

  it('turns right ascension and declination into a celestial unit vector', () => {
    const catalogue = parseCatalogue(padded([9_000, 3_000, -100, 0]));
    const [x, y, z] = Array.from(catalogue.direction.slice(0, 3));
    // α 90°, δ 30°: x = sin α cos δ, y = sin δ, z = cos α cos δ.
    expect(x).toBeCloseTo(Math.cos(30 * RAD), 5);
    expect(y).toBeCloseTo(0.5, 5);
    expect(z).toBeCloseTo(0, 5);
    expect(catalogue.vmag[0]).toBeCloseTo(-1, 5);
    expect(catalogue.bv[0]).toBeCloseTo(0, 5);
  });

  it.each([
    ['another version', { ...padded([0, 0, 0, 0]), version: 2 }],
    ['a broken quadruple', { ...padded([0, 0, 0, 0]), stars: [1, 2, 3] }],
    ['too few stars', file([[0, 0, 0, 0]])],
    ['a right ascension out of range', padded([36_000, 0, 0, 0])],
    ['a declination out of range', padded([0, 9_001, 0, 0])],
    ['a magnitude fainter than 6', padded([0, 0, 601, 0])],
    ['a colour index out of range', padded([0, 0, 0, 401])],
    ['a non-integer', padded([0.5, 0, 0, 0])],
    ['not an object', 'stars'],
  ])('rejects %s', (_, input) => {
    expect(() => parseCatalogue(input)).toThrow();
  });
});

describe('findNamedStar', () => {
  const catalogue = parseCatalogue(stars);

  it.each(Object.keys(NAMED_STARS))('finds %s in the shipped catalogue', (name) => {
    const index = findNamedStar(catalogue, name);
    expect(index).not.toBeNull();
  });

  it('finds Sirius as the brightest star', () => {
    expect(findNamedStar(catalogue, 'Sirius')).toBe(0);
  });

  it('knows nothing of unnamed stars', () => {
    expect(findNamedStar(catalogue, 'Krypton')).toBeNull();
  });
});
