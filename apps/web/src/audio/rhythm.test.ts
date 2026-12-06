import { describe, expect, it } from 'vitest';
import { bellMode, LOOP_PERIOD_S, modeLevel, nextLoopStart } from './rhythm.ts';

describe('bellMode (specs/008 data-model)', () => {
  it('is silent whenever the play policy says no', () => {
    expect(bellMode({ play: false, phase: 'in-flight' })).toBe('silent');
    expect(bellMode({ play: false, phase: 'at-stop' })).toBe('silent');
  });

  it('is flying in flight and parked at a stop', () => {
    expect(bellMode({ play: true, phase: 'in-flight' })).toBe('flying');
    expect(bellMode({ play: true, phase: 'at-stop' })).toBe('parked');
  });

  it('is silent before departure, after return, or before the first state', () => {
    expect(bellMode({ play: true, phase: 'pre-departure' })).toBe('silent');
    expect(bellMode({ play: true, phase: 'returned' })).toBe('silent');
    expect(bellMode({ play: true, phase: null })).toBe('silent');
  });
});

describe('modeLevel (FR-004)', () => {
  it('is full in flight, clearly quieter at a stop, and off when silent', () => {
    expect(modeLevel('flying')).toBe(1);
    expect(modeLevel('parked')).toBeGreaterThan(0);
    expect(modeLevel('parked')).toBeLessThanOrEqual(0.5);
    expect(modeLevel('silent')).toBe(0);
  });
});

describe('nextLoopStart (FR-003)', () => {
  it('starts at once when nothing is playing', () => {
    expect(nextLoopStart(null, 12.5)).toBe(12.5);
  });

  it("restarts the clip every loop period, on the clip's own 0.3 s pulse", () => {
    expect(nextLoopStart(10, 10.1)).toBeCloseTo(10 + LOOP_PERIOD_S);
    expect((LOOP_PERIOD_S / 0.3) % 1).toBeCloseTo(0);
  });

  it('never starts in the past: after a long gap the next copy starts now, not a burst', () => {
    expect(nextLoopStart(1, 100)).toBe(100);
  });
});
