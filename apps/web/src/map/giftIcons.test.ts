import { describe, expect, it } from 'vitest';
import { giftIconPrefix, giftIconSources } from './giftIcons.ts';

describe('gift pictures per gift-bringer (specs/012 FR-014)', () => {
  it("keeps Santa's six pictures and adds Ježíšek's four soft ones", () => {
    expect(giftIconSources().map((s) => s.id)).toEqual(
      ['0', '1', '2', '3', '4', '5'].map((i) => `gift-${i}`),
    );
    expect(giftIconSources('jezisek').map((s) => s.id)).toEqual(
      ['0', '1', '2', '3'].map((i) => `gift-soft-${i}`),
    );
    expect(giftIconPrefix('santa')).toBe('gift-');
    expect(giftIconPrefix('jezisek')).toBe('gift-soft-');
  });

  it('draws them as SVG data URLs', () => {
    for (const { url } of giftIconSources('jezisek')) {
      expect(decodeURIComponent(url)).toMatch(/^data:image\/svg\+xml;charset=utf-8,<svg /);
    }
  });
});
