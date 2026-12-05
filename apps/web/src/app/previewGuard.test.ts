import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { departureUtc, parseRoute, returnUtc } from '@santa/core';
import { previewAction } from './previewGuard.ts';

const route = parseRoute(
  JSON.parse(
    readFileSync(
      join(import.meta.dirname, '../../../../packages/route-data/data/route.json'),
      'utf8',
    ),
  ),
);
const DEP = departureUtc(route, 2026);
const RET = returnUtc(route, 2026);

describe('previewAction (FR-025)', () => {
  it('does nothing in live mode', () => {
    expect(previewAction({ mode: 'live', previewStatus: null, route, liveNowUtc: DEP })).toBeNull();
  });

  it('keeps a running preview going outside the live window', () => {
    for (const live of [DEP - 1, RET, RET + 86_400_000]) {
      expect(
        previewAction({ mode: 'preview', previewStatus: 'playing', route, liveNowUtc: live }),
      ).toBeNull();
    }
  });

  it('ends the preview when the real journey departs, and while it is underway', () => {
    for (const live of [DEP, RET - 1]) {
      expect(
        previewAction({ mode: 'preview', previewStatus: 'playing', route, liveNowUtc: live }),
      ).toBe('live-departure');
    }
  });

  it('prefers the live journey over an ended preview', () => {
    expect(previewAction({ mode: 'preview', previewStatus: 'ended', route, liveNowUtc: DEP })).toBe(
      'live-departure',
    );
  });

  it('exits when the preview reaches the end of the journey', () => {
    expect(
      previewAction({ mode: 'preview', previewStatus: 'ended', route, liveNowUtc: DEP - 1 }),
    ).toBe('exit');
  });
});
