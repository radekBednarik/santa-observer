// The globe's atmosphere halo follows the sun (specs/015 FR-017, research R9). MapLibre's
// atmosphere takes its sun from the style's light: with `anchor: 'map'` it negates
// sphericalToCartesian(position) and turns it with the camera (getSunPos in draw_sky.ts), so the
// light stays fixed to the globe. This inverts that: the position whose negated cartesian is the
// sun's direction in the globe frame.
import type { SunPosition } from '@santa/core';

/** MapLibre's default light distance; only the direction matters for the halo. */
const RADIAL = 1.15;

export function lightPositionForSun(sun: SunPosition): [number, number, number] {
  const [sx, sy, sz] = sun.vector;
  // sphericalToCartesian: x = cos(a + 90°) sin p, y = sin(a + 90°) sin p, z = cos p.
  const polar = (Math.acos(Math.max(-1, Math.min(1, -sz))) * 180) / Math.PI;
  const azimuthal = (Math.atan2(-sy, -sx) * 180) / Math.PI - 90;
  return [RADIAL, ((azimuthal % 360) + 360) % 360, polar];
}
