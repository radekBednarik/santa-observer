import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../map/model/gifts.ts';
import {
  bellMode,
  createBellPattern,
  PAUSE_MAX_S,
  PAUSE_MIN_S,
  VOICES,
  type BellMode,
  type BellVoice,
} from './bellPattern.ts';

const BOTH: BellVoice[] = ['sleigh', 'little-bell'];

describe('bellMode (specs/008 data-model)', () => {
  it('follows the phase while bells may play, else is silent', () => {
    expect(bellMode({ play: true, phase: 'in-flight' })).toBe('flying');
    expect(bellMode({ play: true, phase: 'at-stop' })).toBe('parked');
    expect(bellMode({ play: true, phase: 'pre-departure' })).toBe('silent');
    expect(bellMode({ play: true, phase: 'returned' })).toBe('silent');
    expect(bellMode({ play: true, phase: null })).toBe('silent');
    expect(bellMode({ play: false, phase: 'in-flight' })).toBe('silent');
  });
});

/** [start, end] of each group of overlapping strikes over `seconds` of updates every 50 ms. */
function ringing(voice: BellVoice, seconds: number, modeAt: (t: number) => BellMode) {
  const pattern = createBellPattern(voice, mulberry32(5));
  const groups: [number, number][] = [];
  for (let i = 0; i <= seconds * 20; i++) {
    const t = i / 20;
    for (const strike of pattern.update(t, modeAt(t), null)) {
      const end = strike.at + VOICES[voice].clipS;
      const last = groups.at(-1);
      if (last && strike.at <= last[1]) last[1] = end;
      else groups.push([strike.at, end]);
    }
  }
  return groups;
}

describe.each(BOTH)('%s pattern (specs/027 FR-012, FR-013)', (voice) => {
  it('rings short phrases with pauses of 15 to 40 s in flight, under a third of the time (SC-004)', () => {
    const groups = ringing(voice, 600, () => 'flying');
    expect(groups.length).toBeGreaterThan(10);
    expect(groups[0]?.[0]).toBe(0);
    for (const [start, end] of groups) expect(end - start).toBeLessThanOrEqual(7);
    for (let i = 1; i < groups.length; i++) {
      const gap = (groups[i]?.[0] ?? 0) - (groups[i - 1]?.[1] ?? 0);
      expect(gap).toBeGreaterThanOrEqual(PAUSE_MIN_S);
      expect(gap).toBeLessThanOrEqual(PAUSE_MAX_S + 0.1);
    }
    const total = groups.reduce((sum, [start, end]) => sum + end - start, 0);
    expect(total).toBeLessThan(200);
  });

  it('is quiet at a stop apart from the arrival, and rings again on departure', () => {
    const pattern = createBellPattern(voice, () => 1);
    expect(pattern.update(0, 'parked', 'arrival')).toHaveLength(VOICES[voice].arrival.length);
    for (let t = 1; t < 20; t++) expect(pattern.update(t, 'parked', null)).toEqual([]);
    expect(pattern.update(20, 'flying', 'departure')).toEqual([
      { at: 20, level: VOICES[voice].departure[0]?.level },
    ]);
  });

  it('drops an event within 15 s of the last bells, so fast previews stay calm', () => {
    const pattern = createBellPattern(voice, () => 1);
    const quiet = (VOICES[voice].arrival.at(-1)?.at ?? 0) + VOICES[voice].clipS;
    pattern.update(0, 'parked', 'arrival');
    expect(pattern.update(quiet + 14.9, 'flying', 'departure')).toEqual([]);
    expect(pattern.update(quiet + 15, 'parked', 'arrival')).not.toEqual([]);
  });

  it('waits a full pause after having been silenced, and never catches up', () => {
    const pattern = createBellPattern(voice, () => 0);
    expect(pattern.update(0, 'flying', null)).not.toEqual([]);
    expect(pattern.update(1, 'silent', null)).toEqual([]);
    expect(pattern.update(500, 'flying', null)).toEqual([]);
    expect(pattern.update(514.9, 'flying', null)).toEqual([]);
    expect(pattern.update(515, 'flying', null)).toHaveLength(VOICES[voice].phrase.length);
  });

  it('ignores events while silent', () => {
    expect(createBellPattern(voice, () => 0).update(0, 'silent', 'arrival')).toEqual([]);
  });
});

it("keeps the sleigh bells' beat: the second copy starts on the clip's 0.3 s pulse", () => {
  const second = VOICES.sleigh.phrase[1]?.at ?? 0;
  expect(Math.abs(second / 0.3 - Math.round(second / 0.3))).toBeLessThan(1e-9);
});
