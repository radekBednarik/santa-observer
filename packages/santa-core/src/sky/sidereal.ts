// How far the sky has turned for an instant (specs/023 research R6): Greenwich mean sidereal time,
// IAU 1982, as an angle. A star at right ascension α is over longitude α − θ. Pure function of the
// UTC instant (Constitution I); UT1 is taken as UTC (|UT1 − UTC| < 0.9 s is 0.004°).

const DAY_MS = 86_400_000;
/** Julian day of the Unix epoch. */
const JD_UNIX_EPOCH = 2_440_587.5;
const J2000 = 2_451_545;

/** One turn of Earth relative to the stars: 23 h 56 min 4.0905 s. */
export const SIDEREAL_DAY_MS = 86_164_090.5;

/** Greenwich mean sidereal angle in degrees, [0, 360), for a UTC instant (ms since the epoch). */
export function siderealAngleDeg(utcMs: number): number {
  const days = utcMs / DAY_MS + JD_UNIX_EPOCH - J2000;
  const t = days / 36_525;
  const angle =
    280.46061837 + 360.98564736629 * days + 0.000387933 * t * t - (t * t * t) / 38_710_000;
  const wrapped = angle % 360;
  return wrapped < 0 ? wrapped + 360 : wrapped;
}
