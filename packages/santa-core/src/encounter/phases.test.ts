import { describe, expect, it } from 'vitest';
import {
  ENCOUNTER_KINDS,
  ENCOUNTER_PHASES,
  ENCOUNTER_SECONDS,
  encounterPhaseAt,
} from './phases.ts';

describe('encounter phases', () => {
  it('has seven kinds', () => {
    expect(ENCOUNTER_KINDS).toEqual([
      'jets',
      'ufo',
      'parallel',
      'stork',
      'station',
      'geese',
      'balloons',
    ]);
  });

  it('arrives 30 s, acts 60 s, leaves 30 s: 120 s in all', () => {
    expect(ENCOUNTER_PHASES.map((p) => [p.phase, p.seconds])).toEqual([
      ['arrive', 30],
      ['act', 60],
      ['leave', 30],
    ]);
    expect(ENCOUNTER_SECONDS).toBe(120);
  });

  it('finds the phase and progress, clamped at both ends', () => {
    expect(encounterPhaseAt(-5)).toEqual({ phase: 'arrive', phaseProgress: 0 });
    expect(encounterPhaseAt(15)).toEqual({ phase: 'arrive', phaseProgress: 0.5 });
    expect(encounterPhaseAt(30)).toEqual({ phase: 'act', phaseProgress: 0 });
    expect(encounterPhaseAt(105)).toEqual({ phase: 'leave', phaseProgress: 0.5 });
    expect(encounterPhaseAt(500)).toEqual({ phase: 'leave', phaseProgress: 1 });
  });
});
