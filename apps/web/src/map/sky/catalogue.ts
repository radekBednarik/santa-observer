// The night sky's star catalogue (specs/023 data-model.md): validates the generated stars.json and
// decodes it into the arrays the sky layer uploads. Generated data, but checked on load like the
// route data, so a broken file fails loudly instead of drawing a wrong sky.

const RAD = Math.PI / 180;
const MIN_STARS = 4_000;
const MAX_STARS = 6_000;

export interface Catalogue {
  count: number;
  /** Celestial unit vectors, 3 per star: x = sin α cos δ, y = sin δ, z = cos α cos δ. */
  direction: Float32Array;
  /** Visual magnitude per star. */
  vmag: Float32Array;
  /** B−V colour index per star. */
  bv: Float32Array;
  /** Right ascension and declination (degrees), 2 per star, for lookups. */
  raDec: Float32Array;
}

/**
 * Bright stars the test hook can locate (contracts/sky-debug.md): J2000 right ascension and
 * declination in degrees.
 */
export const NAMED_STARS: Readonly<Record<string, readonly [number, number]>> = {
  Sirius: [101.287, -16.716],
  Canopus: [95.988, -52.696],
  Arcturus: [213.915, 19.182],
  Vega: [279.234, 38.784],
  Capella: [79.172, 45.998],
  Rigel: [78.634, -8.202],
  Procyon: [114.825, 5.225],
  Betelgeuse: [88.793, 7.407],
  Altair: [297.696, 8.868],
  Aldebaran: [68.98, 16.509],
  Antares: [247.352, -26.432],
  Spica: [201.298, -11.161],
  Polaris: [37.955, 89.264],
  Deneb: [310.358, 45.28],
};

const inRange = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;

/** The decoded catalogue, or an error naming what is wrong with the file. */
export function parseCatalogue(input: unknown): Catalogue {
  if (typeof input !== 'object' || input === null) throw new Error('Star catalogue: not an object');
  const { version, stars } = input as { version?: unknown; stars?: unknown };
  if (version !== 1) throw new Error(`Star catalogue: unknown version ${String(version)}`);
  if (!Array.isArray(stars) || stars.length % 4 !== 0) {
    throw new Error('Star catalogue: stars is not a list of quadruples');
  }
  const count = stars.length / 4;
  if (count < MIN_STARS || count > MAX_STARS) {
    throw new Error(
      `Star catalogue: ${String(count)} stars, expected ${String(MIN_STARS)}…${String(MAX_STARS)}`,
    );
  }
  const direction = new Float32Array(count * 3);
  const vmag = new Float32Array(count);
  const bv = new Float32Array(count);
  const raDec = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const [ra, dec, mag, colour] = stars.slice(i * 4, i * 4 + 4) as unknown[];
    if (
      !inRange(ra, 0, 35_999) ||
      !inRange(dec, -9_000, 9_000) ||
      !inRange(mag, -200, 600) ||
      !inRange(colour, -50, 400)
    ) {
      throw new Error(`Star catalogue: star ${String(i)} is out of range`);
    }
    const alpha = (ra / 100) * RAD;
    const delta = (dec / 100) * RAD;
    direction[i * 3] = Math.sin(alpha) * Math.cos(delta);
    direction[i * 3 + 1] = Math.sin(delta);
    direction[i * 3 + 2] = Math.cos(alpha) * Math.cos(delta);
    vmag[i] = mag / 100;
    bv[i] = colour / 100;
    raDec[i * 2] = ra / 100;
    raDec[i * 2 + 1] = dec / 100;
  }
  return { count, direction, vmag, bv, raDec };
}

/** The index of a named bright star (within 0.2°), or null. */
export function findNamedStar(catalogue: Catalogue, name: string): number | null {
  const target = NAMED_STARS[name];
  if (!target) return null;
  const [ra, dec] = target;
  // Stars are brightest first and the named ones are among the brightest: the first match wins.
  for (let i = 0; i < catalogue.count; i++) {
    const dRa = Math.abs((catalogue.raDec[i * 2] ?? 0) - ra);
    const dDec = Math.abs((catalogue.raDec[i * 2 + 1] ?? 0) - dec);
    if (Math.min(dRa, 360 - dRa) * Math.cos(dec * RAD) < 0.2 && dDec < 0.2) return i;
  }
  return null;
}
