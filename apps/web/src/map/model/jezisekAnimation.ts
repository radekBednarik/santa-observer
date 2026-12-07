// Ježíšek's gentle motion (specs/012 FR-011, research R3): the group floats up and down and the
// angels beat their wings. Pure, so the timing is testable; still under reduced motion or low
// quality.

/** Float height in team units (the team is one unit long): at most 3 % of its size. */
export const BOB_AMPLITUDE = 0.02;
const BOB_HZ = 0.5;
export const WING_AMPLITUDE_RAD = (25 * Math.PI) / 180;
const WING_HZ = 1.6;

export interface JezisekPose {
  bob: number;
  wingAngle: number;
}

export function jezisekPose(timeS: number, still: boolean): JezisekPose {
  if (still) return { bob: 0, wingAngle: 0 };
  return {
    bob: BOB_AMPLITUDE * Math.sin(2 * Math.PI * BOB_HZ * timeS),
    wingAngle: WING_AMPLITUDE_RAD * Math.sin(2 * Math.PI * WING_HZ * timeS),
  };
}
