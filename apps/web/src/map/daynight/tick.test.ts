import { describe, expect, it } from 'vitest';
import { daylightBucket } from './tick.ts';

describe('daylightBucket (specs/015 research R10)', () => {
  const t = Date.parse('2026-12-24T18:00:00Z');

  it('changes once a minute in high quality', () => {
    expect(daylightBucket(t, 'high')).toBe(Math.floor(t / 60_000));
    expect(daylightBucket(t + 59_999, 'high')).toBe(daylightBucket(t, 'high'));
    expect(daylightBucket(t + 60_000, 'high')).toBe(daylightBucket(t, 'high') + 1);
  });

  it('changes once every five minutes in low quality', () => {
    expect(daylightBucket(t, 'low')).toBe(Math.floor(t / 300_000));
    expect(daylightBucket(t + 299_999, 'low')).toBe(daylightBucket(t, 'low'));
    expect(daylightBucket(t + 300_000, 'low')).toBe(daylightBucket(t, 'low') + 1);
  });
});
