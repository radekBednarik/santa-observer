import { describe, expect, it } from 'vitest';
import {
  ARRIVAL_GAP_S,
  ARRIVAL_STRIKES,
  createLittleBell,
  FLYING_LEVEL,
  STRIKE_SPACING_S,
} from './littleBell.ts';

/** rng returning the given values in turn (then the last one forever). */
const sequence = (...values: number[]) => {
  let i = 0;
  return () => values[Math.min(i++, values.length - 1)] ?? 0;
};

describe('little bell schedule (specs/012 FR-016, data-model "Little-bell schedule")', () => {
  it('rings softly in flight, every 4 to 7 seconds by the seeded draw', () => {
    const bell = createLittleBell(sequence(0, 1, 0.5));
    expect(bell.update(10, 'flying', false)).toEqual([{ at: 10, level: FLYING_LEVEL }]);
    expect(FLYING_LEVEL).toBe(0.5);
    expect(bell.update(13.9, 'flying', false)).toEqual([]);
    expect(bell.update(14, 'flying', false)).toEqual([{ at: 14, level: FLYING_LEVEL }]); // +4
    expect(bell.update(20.9, 'flying', false)).toEqual([]);
    expect(bell.update(21, 'flying', false)).toEqual([{ at: 21, level: FLYING_LEVEL }]); // +7
    expect(bell.update(25, 'flying', false)).toEqual([]);
    expect(bell.update(26.5, 'flying', false)).toEqual([{ at: 26.5, level: FLYING_LEVEL }]); // +5.5
  });

  it('rings three clear strikes when he arrives', () => {
    const bell = createLittleBell(sequence(0.5));
    expect(ARRIVAL_STRIKES).toBe(3);
    expect(STRIKE_SPACING_S).toBe(0.4);
    expect(bell.update(50, 'parked', true)).toEqual([
      { at: 50, level: 1 },
      { at: 50.4, level: 1 },
      { at: 50.8, level: 1 },
    ]);
  });

  it('stays quiet while he stays at the stop', () => {
    const bell = createLittleBell(sequence(0.5));
    bell.update(50, 'parked', true);
    for (let t = 50.1; t < 70; t += 0.5) expect(bell.update(t, 'parked', false)).toEqual([]);
  });

  it('does not ring again for an arrival within 8 seconds of the last ring', () => {
    const bell = createLittleBell(sequence(0.5));
    expect(ARRIVAL_GAP_S).toBe(8);
    bell.update(50, 'parked', true);
    expect(bell.update(57.9, 'parked', true)).toEqual([]);
    expect(bell.update(58, 'parked', true)).toHaveLength(3);
  });

  it('waits after an arrival ring before ringing in flight again', () => {
    const bell = createLittleBell(sequence(0));
    bell.update(10, 'flying', false);
    bell.update(12, 'parked', true);
    // Next flying ring at least 4 s after the last arrival strike (12.8).
    expect(bell.update(13, 'flying', false)).toEqual([]);
    expect(bell.update(16.7, 'flying', false)).toEqual([]);
    expect(bell.update(16.8, 'flying', false)).toEqual([{ at: 16.8, level: FLYING_LEVEL }]);
  });

  it('never fires missed rings in a burst after a long gap', () => {
    const bell = createLittleBell(sequence(0));
    bell.update(10, 'flying', false);
    const late = bell.update(500, 'flying', false);
    expect(late).toEqual([{ at: 500, level: FLYING_LEVEL }]);
    for (const strike of late) expect(strike.at).toBeGreaterThanOrEqual(500);
  });

  it('starts afresh after silence', () => {
    const bell = createLittleBell(sequence(0));
    bell.update(10, 'parked', true);
    expect(bell.update(11, 'silent', false)).toEqual([]);
    expect(bell.update(12, 'silent', true)).toEqual([]);
    expect(bell.update(13, 'flying', false)).toEqual([{ at: 13, level: FLYING_LEVEL }]);
    expect(bell.update(14, 'parked', true)).toHaveLength(3);
  });
});
