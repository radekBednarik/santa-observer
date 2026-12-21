import { describe, expect, it } from 'vitest';
import {
  ENCOUNTER_KINDS,
  NO_ENCOUNTER,
  type CurrentEncounter,
  type EncounterState,
} from '@santa/core';
import { createEncounterSynth, encounterCue } from './encounterSounds.ts';
import { fakeContext } from './fakeAudio.test-utils.ts';

const during = (phase: CurrentEncounter['phase'], index = 0): EncounterState => ({
  ...NO_ENCOUNTER,
  current: { index, kind: 'geese', phase, phaseProgress: 0, startUtc: 0, endUtc: 120_000 },
});
const frame = (encounter: EncounterState, nowUtc: number) => ({ encounter, nowUtc });

describe('encounterCue (specs/024 FR-014)', () => {
  it('sounds the kind once when the act starts live', () => {
    expect(encounterCue(frame(during('arrive'), 0), frame(during('act'), 100), false)).toBe(
      'geese',
    );
    expect(encounterCue(frame(during('act'), 100), frame(during('act'), 200), false)).toBeNull();
  });

  it('stays quiet after a jump, a switch or on the first frame', () => {
    expect(encounterCue(null, frame(during('act'), 0), false)).toBeNull();
    expect(encounterCue(frame(during('arrive'), 0), frame(during('act'), 5000), false)).toBeNull();
    expect(encounterCue(frame(during('arrive'), 0), frame(during('act'), 100), true)).toBeNull();
    expect(encounterCue(frame(NO_ENCOUNTER, 0), frame(NO_ENCOUNTER, 100), false)).toBeNull();
  });
});

describe('createEncounterSynth', () => {
  it('plays every kind, and frees its nodes when the sounds end', () => {
    for (const kind of ENCOUNTER_KINDS) {
      const f = fakeContext();
      const synth = createEncounterSynth(f.ctx, f.destination);
      synth.play(kind, 1);
      expect(synth.state.played).toBe(1);
      const started = [...f.oscillators, ...f.sources].filter((s) => s.startedAt !== null);
      expect(started.length).toBeGreaterThan(0);
      for (const s of started) s.end();
      expect(f.gains.every((g) => g.disconnected)).toBe(true);
    }
  });

  it('is silent at zero gain and after dispose', () => {
    const f = fakeContext();
    const synth = createEncounterSynth(f.ctx, f.destination);
    synth.play('ufo', 0);
    synth.dispose();
    synth.play('ufo', 1);
    expect(synth.state.played).toBe(0);
  });
});
