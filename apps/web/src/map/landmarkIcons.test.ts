import { describe, expect, it } from 'vitest';
import { landmarkIconSources, landmarkSvg } from './landmarkIcons.ts';
import { landmarkIcon } from './placeLayers.ts';

describe('landmark pictures', () => {
  it('has one picture per landmark kind, under the ids the layer asks for', () => {
    const sources = landmarkIconSources();
    expect(sources.map((s) => s.id)).toEqual([landmarkIcon('natural'), landmarkIcon('built')]);
    for (const { url } of sources) expect(url).toMatch(/^data:image\/svg\+xml;charset=utf-8,/);
  });

  it('draws a different picture for natural and built sights', () => {
    expect(landmarkSvg('natural')).not.toBe(landmarkSvg('built'));
    expect(landmarkSvg('natural')).toContain('width="64"');
  });
});
