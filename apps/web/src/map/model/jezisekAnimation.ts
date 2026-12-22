// Ježíšek's gentle motion (specs/012 FR-011, research R3): the group floats up and down and the
// angels beat their wings. Pure, so the timing is testable; still under reduced motion or low
// quality.
import { angelBeat, type WingBeat } from './bendyWing.ts';

/** Float height in team units (the team is one unit long): at most 3 % of its size. */
export const BOB_AMPLITUDE = 0.02;
const BOB_HZ = 0.5;
export const WING_AMPLITUDE_RAD = (25 * Math.PI) / 180;
const WING_HZ = 1.6;

export interface JezisekPose {
  bob: number;
  wings: WingBeat;
}

export function jezisekPose(timeS: number, still: boolean): JezisekPose {
  const wings = angelBeat(timeS, still, { hz: WING_HZ, amplitude: WING_AMPLITUDE_RAD });
  return {
    bob: still ? 0 : BOB_AMPLITUDE * Math.sin(2 * Math.PI * BOB_HZ * timeS),
    wings,
  };
}
