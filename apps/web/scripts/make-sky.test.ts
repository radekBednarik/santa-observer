import { describe, expect, it } from 'vitest';
import { buildCatalogue, parseBsc5Line } from './make-sky.ts';

// Real BSC5 records (bsc5.dat, fixed width), trailing columns trimmed where irrelevant.
const SIRIUS =
  '2491  9Alp CMaBD-16 1591  48915151881 257I   5423           064044.6-163444064508.9-164258227.22-08.88-1.46   0.00 -0.05 -0.03   A1Vm               -0.553-1.205 +.375-008SBO    13 10.3  11.2AB   4*';
const POLARIS =
  ' 424  1Alp UMiBD+88    8   8890   308 907    1477  Alp UMi  012233.7+884626023148.7+891551123.28 26.46 2.02  +0.60 +0.38 +0.31   F7:Ib-II          v+0.038-0.015 +.007-017SBO    17  6.8  18.4AB   5*';
const FAINT =
  '   1          BD+44 4550      3 36042          46           000001.1+444022000509.9+451345114.44-16.88 6.70  +0.07 +0.08         A1Vn               -0.012-0.018      -018      195  4.2  21.6AC   3';
const NOVA = '  92 NOVA 1572                                     B Cas';

describe('parseBsc5Line', () => {
  it('reads the J2000 position, magnitude and colour index of Sirius', () => {
    expect(parseBsc5Line(SIRIUS)).toEqual({ ra: 10129, dec: -1672, vmag: -146, bv: 0 });
  });

  it('reads a northern star', () => {
    expect(parseBsc5Line(POLARIS)).toEqual({ ra: 3795, dec: 8926, vmag: 202, bv: 60 });
  });

  it('skips entries without a position (novae, removed objects)', () => {
    expect(parseBsc5Line(NOVA)).toBeNull();
  });

  it('writes a missing colour index as 0.60', () => {
    const noColour = `${SIRIUS.slice(0, 109)}     ${SIRIUS.slice(114)}`;
    expect(parseBsc5Line(noColour)?.bv).toBe(60);
  });
});

describe('buildCatalogue', () => {
  it('keeps stars of magnitude 6.0 or brighter, brightest first', () => {
    const catalogue = buildCatalogue([FAINT, POLARIS, NOVA, SIRIUS].join('\n'));
    expect(catalogue.version).toBe(1);
    expect(catalogue.source).toBe('BSC5');
    expect(catalogue.stars).toEqual([10129, -1672, -146, 0, 3795, 8926, 202, 60]);
  });
});
