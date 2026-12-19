// Builds the star catalogue of the globe's night sky (specs/023 research R1) from the Yale Bright
// Star Catalogue, 5th revised edition (Hoffleit & Warren 1991, NASA ADC / CDS V/50):
// the stars of visual magnitude 6.0 or brighter, J2000 positions, magnitude and B−V colour index,
// in hundredths, brightest first. Deterministic: the same input gives the same bytes.
//
//   curl -o /tmp/bsc5.dat.gz http://tdc-www.harvard.edu/catalogs/bsc5.dat.gz
//   node apps/web/scripts/make-sky.ts /tmp/bsc5.dat.gz
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

/** The faintest magnitude kept: the naked-eye sky (spec FR-002). */
export const FAINTEST_VMAG = 6.0;
/** B−V written for the few stars without one: a sun-like white. */
const MISSING_BV = 0.6;

export interface CatalogueStar {
  /** Right ascension, hundredths of a degree (0…35,999). */
  ra: number;
  /** Declination, hundredths of a degree (−9,000…9,000). */
  dec: number;
  /** Visual magnitude, hundredths. */
  vmag: number;
  /** B−V colour index, hundredths. */
  bv: number;
}

export interface CatalogueFile {
  version: 1;
  source: 'BSC5';
  /** Flat quadruples [ra, dec, vmag, bv] (data-model.md). */
  stars: number[];
}

/** Bytes `from`…`to` of a record, 1-based and inclusive, as in the catalogue's ReadMe. */
const field = (line: string, from: number, to: number) => line.slice(from - 1, to).trim();

/** One BSC5 record, or null for entries without a J2000 position or magnitude. */
export function parseBsc5Line(line: string): CatalogueStar | null {
  const raH = field(line, 76, 77);
  const vmagText = field(line, 103, 107);
  if (raH === '' || vmagText === '') return null;
  const ra =
    (Number(raH) + Number(field(line, 78, 79)) / 60 + Number(field(line, 80, 83)) / 3600) * 15;
  const sign = field(line, 84, 84) === '-' ? -1 : 1;
  const dec =
    sign *
    (Number(field(line, 85, 86)) +
      Number(field(line, 87, 88)) / 60 +
      Number(field(line, 89, 90)) / 3600);
  const vmag = Number(vmagText);
  const bvText = field(line, 110, 114);
  const bv = bvText === '' ? MISSING_BV : Number(bvText);
  if (![ra, dec, vmag, bv].every(Number.isFinite)) return null;
  return {
    ra: Math.round(ra * 100) % 36_000,
    dec: Math.round(dec * 100),
    vmag: Math.round(vmag * 100),
    bv: Math.round(bv * 100),
  };
}

/** The shipped catalogue from the text of bsc5.dat. */
export function buildCatalogue(text: string): CatalogueFile {
  const stars = text
    .split('\n')
    .map(parseBsc5Line)
    .filter((star): star is CatalogueStar => star !== null && star.vmag <= FAINTEST_VMAG * 100)
    // Brightest first (drawn last, on top); ties by position, so the order is stable.
    .sort((a, b) => a.vmag - b.vmag || a.ra - b.ra || a.dec - b.dec);
  return {
    version: 1,
    source: 'BSC5',
    stars: stars.flatMap((star) => [star.ra, star.dec, star.vmag, star.bv]),
  };
}

if (import.meta.main) {
  const input = process.argv[2];
  if (!input) {
    console.error('Usage: node apps/web/scripts/make-sky.ts <bsc5.dat or bsc5.dat.gz>');
    process.exit(1);
  }
  const raw = readFileSync(input);
  const text = (input.endsWith('.gz') ? gunzipSync(raw) : raw).toString('latin1');
  const catalogue = buildCatalogue(text);
  const out = fileURLToPath(new URL('../src/map/sky/stars.json', import.meta.url));
  writeFileSync(out, `${JSON.stringify(catalogue)}\n`);
  console.log(`Wrote ${String(catalogue.stars.length / 4)} stars to ${out}`);
}
