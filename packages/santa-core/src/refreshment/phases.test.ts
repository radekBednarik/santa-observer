import { describe, expect, it } from 'vitest';
import { AIR_DROP_PHASES, drinkWindow, durationOf, phaseAt, PIT_STOP_PHASES } from './phases.ts';

describe('refreshment phases', () => {
  it('has the clarified phase lengths', () => {
    expect(PIT_STOP_PHASES.map((p) => [p.phase, p.seconds])).toEqual([
      ['landing', 20],
      ['drinking', 140],
      ['take-off', 20],
    ]);
    expect(AIR_DROP_PHASES.map((p) => [p.phase, p.seconds])).toEqual([
      ['fly-in', 25],
      ['lower', 15],
      ['drinking', 40],
      ['raise', 15],
      ['fly-away', 25],
    ]);
    expect(durationOf('pit-stop')).toBe(180);
    expect(durationOf('air-drop')).toBe(120);
  });

  it('gives the drinking window', () => {
    expect(drinkWindow('pit-stop')).toEqual({ start: 20, end: 160 });
    expect(drinkWindow('air-drop')).toEqual({ start: 40, end: 80 });
  });

  it('finds the phase and progress at boundaries', () => {
    expect(phaseAt('pit-stop', 0)).toEqual({ phase: 'landing', phaseProgress: 0 });
    expect(phaseAt('pit-stop', 10)).toEqual({ phase: 'landing', phaseProgress: 0.5 });
    expect(phaseAt('pit-stop', 20)).toEqual({ phase: 'drinking', phaseProgress: 0 });
    expect(phaseAt('pit-stop', 170)).toEqual({ phase: 'take-off', phaseProgress: 0.5 });
    expect(phaseAt('air-drop', 40)).toEqual({ phase: 'drinking', phaseProgress: 0 });
    expect(phaseAt('air-drop', 95)).toEqual({ phase: 'fly-away', phaseProgress: 0 });
  });

  it('clamps outside the refreshment', () => {
    expect(phaseAt('air-drop', -5)).toEqual({ phase: 'fly-in', phaseProgress: 0 });
    expect(phaseAt('air-drop', 500)).toEqual({ phase: 'fly-away', phaseProgress: 1 });
  });
});
