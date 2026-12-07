import { describe, expect, it } from 'vitest';
import { contrastRatio, PALETTE, SACRAL_PALETTE, TEXT_PAIRS } from './palette.ts';

describe('contrastRatio (WCAG 2.x)', () => {
  it('matches the reference values', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrastRatio('#ffffff', '#000000')).toBeCloseTo(21, 5);
    expect(contrastRatio('#777777', '#777777')).toBeCloseTo(1, 5);
    expect(contrastRatio('#767676', '#ffffff')).toBeCloseTo(4.54, 2);
  });
});

describe('festive palette (specs/011 FR-021, FR-028)', () => {
  it('uses red, green and gold on a dark night background', () => {
    for (const key of ['night', 'panel', 'text', 'gold', 'red', 'green'] as const) {
      expect(PALETTE[key]).toMatch(/^#[0-9a-f]{6}$/);
    }
    expect(contrastRatio(PALETTE.night, '#000000')).toBeLessThan(1.6); // dark
  });

  it.each(TEXT_PAIRS)('keeps %s on %s readable (AA, 4.5:1)', (fg, bg) => {
    expect(contrastRatio(PALETTE[fg], PALETTE[bg])).toBeGreaterThanOrEqual(4.5);
  });
});

describe("Ježíšek's sacral palette (specs/012 FR-020, FR-021)", () => {
  it('is night blue, white and gold, without holly red or green', () => {
    expect(contrastRatio(SACRAL_PALETTE.night, '#000000')).toBeLessThan(1.6);
    expect(SACRAL_PALETTE.gold).toBe(PALETTE.gold);
    expect(SACRAL_PALETTE.red).not.toBe(PALETTE.red);
    expect(SACRAL_PALETTE.green).not.toBe(PALETTE.green);
    const blue = (hex: string) => parseInt(hex.slice(5, 7), 16) > parseInt(hex.slice(1, 3), 16);
    for (const key of ['night', 'panel', 'control'] as const)
      expect(blue(SACRAL_PALETTE[key])).toBe(true);
  });

  it.each(TEXT_PAIRS)('keeps %s on %s readable (AA, 4.5:1)', (fg, bg) => {
    expect(contrastRatio(SACRAL_PALETTE[fg], SACRAL_PALETTE[bg])).toBeGreaterThanOrEqual(4.5);
  });
});
