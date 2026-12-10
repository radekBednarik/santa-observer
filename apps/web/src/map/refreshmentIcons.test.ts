import { describe, expect, it } from 'vitest';
import {
  angelsSvg,
  helperIcon,
  mugSvg,
  planeSvg,
  refreshmentIconSources,
  standIcon,
} from './refreshmentIcons.ts';

describe('refreshment pictures (specs/016)', () => {
  it('has a fresh and a used mug per drink and a helper with and without rope', () => {
    expect(
      refreshmentIconSources()
        .map((s) => s.id)
        .sort(),
    ).toEqual(
      [
        'helper-angels',
        'helper-angels-rope',
        'helper-plane',
        'helper-plane-rope',
        'stand-cocoa',
        'stand-cocoa-used',
        'stand-eggnog',
        'stand-eggnog-used',
      ].sort(),
    );
    expect(standIcon('eggnog', true)).toBe('stand-eggnog-used');
    expect(helperIcon('jezisek', false)).toBe('helper-angels');
  });

  it('draws steam only on fresh mugs and the basket only with the rope', () => {
    expect(mugSvg('eggnog', false)).toContain('stroke="#ffffff"');
    expect(mugSvg('eggnog', true)).not.toContain('stroke="#ffffff"');
    expect(planeSvg(true)).toContain('stroke-dasharray');
    expect(planeSvg(false)).not.toContain('stroke-dasharray');
    expect(angelsSvg(true)).toContain('stroke-dasharray');
  });

  it('keeps the helper images 64 by 96 so the rope ends at the anchor', () => {
    for (const svg of [planeSvg(true), angelsSvg(false)]) {
      expect(svg).toContain('width="64" height="96"');
    }
    for (const { url } of refreshmentIconSources())
      expect(url.startsWith('data:image/svg+xml')).toBe(true);
  });
});
