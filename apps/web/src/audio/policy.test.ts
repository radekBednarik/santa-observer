import { describe, expect, it } from 'vitest';
import type { JourneyPhase } from '@santa/core';
import { shouldPlay, type PlayInput } from './policy.ts';

const base: PlayInput = {
  supported: true,
  unlocked: true,
  enabled: true,
  visible: true,
  phase: 'in-flight',
};

describe('shouldPlay', () => {
  it('plays during the night when everything allows it', () => {
    expect(shouldPlay(base)).toBe(true);
    expect(shouldPlay({ ...base, phase: 'at-stop' })).toBe(true);
  });

  it.each<JourneyPhase>(['pre-departure', 'returned'])('is silent %s (FR-013)', (phase) => {
    expect(shouldPlay({ ...base, phase })).toBe(false);
  });

  it.each<keyof PlayInput>(['supported', 'unlocked', 'enabled', 'visible'])(
    'is silent when %s is false (FR-008, FR-009, FR-014)',
    (key) => {
      expect(shouldPlay({ ...base, [key]: false })).toBe(false);
    },
  );

  it('is silent with no journey state yet', () => {
    expect(shouldPlay({ ...base, phase: null })).toBe(false);
  });
});
