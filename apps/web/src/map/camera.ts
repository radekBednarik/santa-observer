// Camera stepping for the chase view and the compass reset (specs/005 research R6, R7): the
// follow controller re-centres every frame with jumpTo, so smooth turns are done by stepping the
// bearing and pitch a little each frame instead of with an easeTo it would interrupt.

/** Turn rate of the chase view: proportional to the remaining turn, between these limits. */
export const CHASE_GAIN_PER_S = 4;
export const CHASE_MIN_DEG_PER_S = 2;
export const CHASE_MAX_DEG_PER_S = 120;
/** Hand turn (degrees) that ends "Behind Santa"; smaller sideways wobble is ignored (FR-011). */
export const CHASE_BREAK_DEG = 3;

/** Wrap an angle into (-180, 180]. */
function wrap(deg: number): number {
  const wrapped = ((((deg + 180) % 360) + 360) % 360) - 180;
  return wrapped === -180 ? 180 : wrapped;
}

/** Shortest signed turn from `from` to `to`, in (-180, 180]. */
export function bearingDiff(from: number, to: number): number {
  return wrap(to - from);
}

/** One frame of the chase turn towards `target`: the short way round, rate limited, no overshoot. */
export function stepBearing(current: number, target: number, dtMs: number): number {
  if (!(dtMs > 0)) return current;
  const diff = bearingDiff(current, target);
  const rate = Math.min(
    CHASE_MAX_DEG_PER_S,
    Math.max(CHASE_MIN_DEG_PER_S, Math.abs(diff) * CHASE_GAIN_PER_S),
  );
  const step = Math.min(Math.abs(diff), (rate * dtMs) / 1000);
  return wrap(current + Math.sign(diff) * step);
}

/** Move `current` towards `target` by at most `ratePerS × dt`, without overshooting. */
export function stepToward(
  current: number,
  target: number,
  dtMs: number,
  ratePerS: number,
): number {
  if (!(dtMs > 0)) return current;
  const diff = target - current;
  const step = Math.min(Math.abs(diff), (ratePerS * dtMs) / 1000);
  return current + Math.sign(diff) * step;
}
