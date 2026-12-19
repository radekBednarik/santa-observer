// What the night sky draws at a rendering quality (specs/023 research R8). Low quality covers
// reduced motion and slow devices (quality.ts): the stars stay, the twinkle and the Milky Way go,
// and the Milky Way picture is then never downloaded.
import type { Quality } from '../quality.ts';

export interface SkyPlan {
  stars: boolean;
  milkyWay: boolean;
  twinkle: boolean;
}

export function skyPlan(quality: Quality): SkyPlan {
  const high = quality === 'high';
  return { stars: true, milkyWay: high, twinkle: high };
}
