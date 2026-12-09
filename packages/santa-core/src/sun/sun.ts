// Where the sun is for an instant (specs/015 research R1, R2): the NOAA / Meeus low-precision solar
// ephemeris, about 0.01° in declination and seconds in the equation of time for 1800-2100. Pure
// functions of the UTC instant (Constitution I), shared by the 2D and 3D views (II).

const RAD = Math.PI / 180;
const DAY_MS = 86_400_000;
/** Julian day of the Unix epoch. */
const JD_UNIX_EPOCH = 2_440_587.5;
const J2000 = 2_451_545;
/** Sun elevation at which the night is complete (astronomical twilight ends). */
export const NIGHT_ELEVATION_DEG = -18;

export interface SunPosition {
  /** Subsolar latitude (the solar declination), degrees. */
  readonly lat: number;
  /** Subsolar longitude, degrees in (−180, 180]. */
  readonly lng: number;
  /**
   * Unit vector towards the sun in MapLibre's globe frame: x = sin λ cos φ, y = sin φ,
   * z = cos λ cos φ (the frame of `placement.ts` in the web app).
   */
  readonly vector: readonly [number, number, number];
}

const normaliseLng = (lng: number): number => {
  const wrapped = ((((lng + 180) % 360) + 360) % 360) - 180;
  return wrapped === -180 ? 180 : wrapped;
};

/** The subsolar point and the sun direction for a UTC instant (ms since the Unix epoch). */
export function sunPosition(utcMs: number): SunPosition {
  // Julian centuries since J2000 (UT is used for TT: ΔT ≈ 70 s moves the sun by 0.0008°).
  const t = (utcMs / DAY_MS + JD_UNIX_EPOCH - J2000) / 36_525;
  const meanLongitude = (280.46646 + t * (36_000.76983 + t * 0.0003032)) % 360;
  const meanAnomaly = 357.52911 + t * (35_999.05029 - 0.0001537 * t);
  const eccentricity = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);
  const m = meanAnomaly * RAD;
  const centre =
    Math.sin(m) * (1.914602 - t * (0.004817 + 0.000014 * t)) +
    Math.sin(2 * m) * (0.019993 - 0.000101 * t) +
    Math.sin(3 * m) * 0.000289;
  const omega = (125.04 - 1934.136 * t) * RAD;
  // Apparent longitude: true longitude corrected for nutation and aberration.
  const apparent = (meanLongitude + centre - 0.00569 - 0.00478 * Math.sin(omega)) * RAD;
  const meanObliquity =
    23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60;
  const obliquity = (meanObliquity + 0.00256 * Math.cos(omega)) * RAD;
  const declination = Math.asin(Math.sin(obliquity) * Math.sin(apparent));

  // Equation of time (radians of hour angle): apparent minus mean solar time.
  const y = Math.tan(obliquity / 2) ** 2;
  const l0 = meanLongitude * RAD;
  const equationOfTime =
    y * Math.sin(2 * l0) -
    2 * eccentricity * Math.sin(m) +
    4 * eccentricity * y * Math.sin(m) * Math.cos(2 * l0) -
    0.5 * y * y * Math.sin(4 * l0) -
    1.25 * eccentricity * eccentricity * Math.sin(2 * m);

  // The sun is overhead where the apparent solar time is noon.
  const utcHours = (((utcMs % DAY_MS) + DAY_MS) % DAY_MS) / 3_600_000;
  const lng = normaliseLng(-15 * (utcHours - 12) - equationOfTime / RAD);
  const lat = declination / RAD;
  const cosLat = Math.cos(declination);
  return {
    lat,
    lng,
    vector: [Math.sin(lng * RAD) * cosLat, Math.sin(declination), Math.cos(lng * RAD) * cosLat],
  };
}

/** The sun's elevation above the horizon at a place, degrees (−90…90; centre, no refraction). */
export function sunElevationDeg(sun: SunPosition, lat: number, lng: number): number {
  const phi = lat * RAD;
  const delta = sun.lat * RAD;
  const sine =
    Math.sin(phi) * Math.sin(delta) +
    Math.cos(phi) * Math.cos(delta) * Math.cos((lng - sun.lng) * RAD);
  return Math.asin(Math.max(-1, Math.min(1, sine))) / RAD;
}

/**
 * How much daylight a sun elevation gives: 1 at or above the horizon, 0 at or below −18°, a
 * smoothstep through twilight so the fade has no visible edge (the GLSL shading uses the same).
 */
export function daylight(elevationDeg: number): number {
  const x = Math.max(0, Math.min(1, (elevationDeg - NIGHT_ELEVATION_DEG) / -NIGHT_ELEVATION_DEG));
  return x * x * (3 - 2 * x);
}

/** Daylight at a place for a sun position. */
export function daylightAt(sun: SunPosition, lat: number, lng: number): number {
  return daylight(sunElevationDeg(sun, lat, lng));
}
