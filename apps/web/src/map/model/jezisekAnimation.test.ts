import { describe, expect, it } from 'vitest';
import { wingSlope } from './bendyWing.ts';
import { BOB_AMPLITUDE, jezisekPose, WING_AMPLITUDE_RAD } from './jezisekAnimation.ts';

describe('jezisekPose (specs/012 FR-011)', () => {
  it('floats gently and beats the wings', () => {
    expect(BOB_AMPLITUDE).toBeLessThanOrEqual(0.03);
    expect(WING_AMPLITUDE_RAD).toBeCloseTo((25 * Math.PI) / 180, 6);
    let maxBob = 0;
    let maxWing = 0;
    for (let t = 0; t < 4; t += 0.01) {
      const pose = jezisekPose(t, false);
      maxBob = Math.max(maxBob, Math.abs(pose.bob));
      maxWing = Math.max(maxWing, Math.abs(wingSlope({ ...pose.wings, fold: 0 }, 1)));
    }
    expect(maxBob).toBeCloseTo(BOB_AMPLITUDE, 3);
    expect(maxWing).toBeCloseTo(WING_AMPLITUDE_RAD, 2);
  });

  it('bobs at 0.5 Hz and beats at 1.6 Hz', () => {
    expect(jezisekPose(0.5, false).bob).toBeCloseTo(BOB_AMPLITUDE, 6);
    expect(jezisekPose(2, false).bob).toBeCloseTo(0, 6);
    expect(jezisekPose(1 / 1.6, false).wings.phase).toBeCloseTo(2 * Math.PI, 6);
  });

  it('stays still under reduced motion or low quality', () => {
    expect(jezisekPose(0.5, true)).toMatchObject({ bob: 0, wings: { strength: 0 } });
  });
});
