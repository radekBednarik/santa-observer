import { describe, expect, it } from 'vitest';
import { createRng } from './random.ts';
import { bellMode, planShake, TROT_INTERVAL_S, type BellMode, type Shake } from './rhythm.ts';

describe('bellMode (specs/008 data-model)', () => {
  it('is silent whenever the play policy says no', () => {
    expect(bellMode({ play: false, phase: 'in-flight' })).toBe('silent');
    expect(bellMode({ play: false, phase: 'at-stop' })).toBe('silent');
  });

  it('trots in flight and idles at a stop', () => {
    expect(bellMode({ play: true, phase: 'in-flight' })).toBe('trot');
    expect(bellMode({ play: true, phase: 'at-stop' })).toBe('idle');
  });

  it('is silent before departure, after return, or before the first state', () => {
    expect(bellMode({ play: true, phase: 'pre-departure' })).toBe('silent');
    expect(bellMode({ play: true, phase: 'returned' })).toBe('silent');
    expect(bellMode({ play: true, phase: null })).toBe('silent');
  });
});

/** Plan shakes for `seconds` of one mode from t = 0, as the scheduler would. */
function run(mode: BellMode, seconds: number, seed = 1): Shake[] {
  const rng = createRng(seed);
  const shakes: Shake[] = [];
  let previous: number | null = null;
  for (let index = 0; ; index++) {
    const shake = planShake(mode, previous, previous ?? 0, rng, index);
    if (!shake || shake.time >= seconds) break;
    shakes.push(shake);
    previous = shake.time;
  }
  return shakes;
}

const gaps = (shakes: Shake[]) => shakes.slice(1).map((s, i) => s.time - (shakes[i]?.time ?? 0));

describe('planShake: trot (FR-003, SC-001)', () => {
  const shakes = run('trot', 60);

  it('rings 90 to 180 shakes a minute (1.5 to 3 per second)', () => {
    expect(shakes.length).toBeGreaterThanOrEqual(90);
    expect(shakes.length).toBeLessThanOrEqual(180);
  });

  it('keeps every gap within 10% of the beat, but not all equal', () => {
    for (const gap of gaps(shakes)) {
      expect(Math.abs(gap - TROT_INTERVAL_S)).toBeLessThanOrEqual(TROT_INTERVAL_S * 0.1);
    }
    expect(new Set(gaps(shakes).map((g) => g.toFixed(4))).size).toBeGreaterThan(5);
  });

  it('accents every other shake and varies loudness and pitch a little', () => {
    const strong = shakes.filter((_, i) => i % 2 === 0).map((s) => s.gain);
    const weak = shakes.filter((_, i) => i % 2 === 1).map((s) => s.gain);
    expect(Math.min(...strong)).toBeGreaterThan(Math.max(...weak));
    expect(Math.max(...strong)).toBeLessThanOrEqual(1);
    for (const s of shakes) {
      expect(s.rate).toBeGreaterThanOrEqual(0.96);
      expect(s.rate).toBeLessThanOrEqual(1.04);
    }
    expect(new Set(strong.map((g) => g.toFixed(4))).size).toBeGreaterThan(5);
  });

  it('is the same for the same seed and differs for another', () => {
    expect(run('trot', 10, 5)).toEqual(run('trot', 10, 5));
    expect(run('trot', 10, 5)).not.toEqual(run('trot', 10, 6));
  });
});

describe('planShake: idle at a stop (FR-004)', () => {
  const shakes = run('idle', 3000);

  it('jingles on average no more than once every 1.5 s, with gaps of 1.8-4.2 s', () => {
    const all = gaps(shakes);
    const mean = all.reduce((a, b) => a + b, 0) / all.length;
    expect(mean).toBeGreaterThanOrEqual(1.5);
    expect(Math.min(...all)).toBeGreaterThanOrEqual(1.8);
    expect(Math.max(...all)).toBeLessThanOrEqual(4.2);
  });

  it('is softer than the trot', () => {
    const trotQuietest = Math.min(...run('trot', 60).map((s) => s.gain));
    for (const s of shakes) {
      expect(s.gain).toBeGreaterThanOrEqual(0.3);
      expect(s.gain).toBeLessThanOrEqual(0.45);
      expect(s.gain).toBeLessThan(trotQuietest);
    }
  });
});

describe('planShake: timing rules', () => {
  it('plans nothing when silent', () => {
    expect(planShake('silent', null, 0, createRng(1), 0)).toBeNull();
  });

  it('starts at once with no previous shake', () => {
    expect(planShake('trot', null, 12.5, createRng(1), 0)?.time).toBe(12.5);
    expect(planShake('idle', null, 12.5, createRng(1), 0)?.time).toBe(12.5);
  });

  it('never plans in the past: after a long gap the next shake is now, not a burst', () => {
    const shake = planShake('trot', 1, 100, createRng(1), 3);
    expect(shake?.time).toBe(100);
  });
});
