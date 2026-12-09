import { describe, expect, it } from 'vitest';
import { homePhase, ROLL_OUT_MS } from './homePhase.ts';

const DEP = 1_000_000_000;
const RET = DEP + 86_400_000;

describe('homePhase (specs/014 data-model "HomePhase")', () => {
  it('rolls out for 12 s', () => {
    expect(ROLL_OUT_MS).toBe(12_000);
  });

  it.each([
    ['long before departure', DEP - 3_600_000, 'parked', 0],
    ['just before the roll-out', DEP - ROLL_OUT_MS - 1, 'parked', 0],
    ['at the start of the roll-out', DEP - ROLL_OUT_MS, 'leaving', 0],
    ['halfway through the roll-out', DEP - ROLL_OUT_MS / 2, 'leaving', 0.5],
    ['at departure', DEP, 'away', 0],
    ['during the journey', DEP + 3_600_000, 'away', 0],
    ['just before the return', RET - 1, 'away', 0],
    ['at the return', RET, 'landing', 0],
    ['halfway through the landing', RET + ROLL_OUT_MS / 2, 'landing', 0.5],
    ['at the end of the landing', RET + ROLL_OUT_MS, 'parked', 0],
    ['long after the return', RET + 3_600_000, 'parked', 0],
  ] as const)('%s → %s', (_, now, kind, progress) => {
    const phase = homePhase(now, DEP, RET, false);
    expect(phase.kind).toBe(kind);
    expect(phase.progress).toBeCloseTo(progress, 9);
  });

  it('keeps progress below 1', () => {
    expect(homePhase(DEP - 0.001, DEP, RET, false).progress).toBeLessThan(1);
    expect(homePhase(RET + ROLL_OUT_MS - 0.001, DEP, RET, false).progress).toBeLessThan(1);
  });

  it('parks instead of animating under reduced motion', () => {
    expect(homePhase(DEP - ROLL_OUT_MS / 2, DEP, RET, true)).toEqual({
      kind: 'parked',
      progress: 0,
    });
    expect(homePhase(RET + ROLL_OUT_MS / 2, DEP, RET, true)).toEqual({
      kind: 'parked',
      progress: 0,
    });
    expect(homePhase(DEP, DEP, RET, true).kind).toBe('away');
  });
});
