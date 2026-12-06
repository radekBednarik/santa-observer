// Leg geometry with departure arcs (specs/006 research R1-R8): each leg after the first starts
// with a circular turn from the arrival heading at the previous stop onto the great circle to the
// next stop, then follows that great circle. Short hops that cannot turn gently on an arc pivot in
// place at the end of the stop instead (R2a). Geometry depends on the route only (not the year).
import { bearing } from '@turf/bearing';
import { destination } from '@turf/destination';
import { earthRadius } from '@turf/helpers';
import type { GeoPoint, Route, Stop } from '../route/schema.ts';
import {
  greatCircleDistanceKm,
  initialBearingDeg,
  interpolateGreatCircle,
  type LngLat,
} from '../geo/geo.ts';

/** Arc radius as a fraction of the leg's length (research R2). */
export const ARC_FRACTION = 0.05;
/** Upper limit of the arc radius, unless the leg is so fast that a gentle turn needs more. */
export const ARC_MAX_RADIUS_KM = 40;
/** Absolute arc radius limit (spec FR-005); a leg that would need more pivots instead. */
export const ARC_HARD_MAX_RADIUS_KM = 150;
/** Largest lean of the 3D sleigh in a turn (spec FR-011). */
export const MAX_BANK_DEG = 15;
/** Turn angle over which the bank builds up and fades out. */
export const BANK_RAMP_DEG = 15;
/** Course changes smaller than this need no arc. */
export const MIN_TURN_DEG = 0.5;
/** Fastest natural turn: arcs turning faster become pivots; pivots peak at this rate (R2a). */
export const MAX_TURN_DEG_PER_S = 30;

/** Arc turn per drawn segment at the default path step (12 segments for a 90° turn). */
const ARC_SEGMENT_DEG = 7.5;
const DEFAULT_STEP_KM = 100;
/** Turns at least this large count as U-turns and always go right. */
const U_TURN_DEG = 179.5;
/** Legs shorter than this are "at the same place". */
const MIN_LEG_KM = 0.001;
const KM_PER_RADIAN = earthRadius / 1000;
const RAD = Math.PI / 180;
const SCAN_STEP_RAD = 5 * RAD;

export interface DepartureArc {
  center: GeoPoint;
  radiusKm: number;
  /** Bearing from `center` to the leg start. */
  startBearingDeg: number;
  /** +1 turns right (clockwise), -1 left; an exact U-turn turns right. */
  turnSign: 1 | -1;
  /** Turn angle at the arc exit, radians. */
  turnRad: number;
}

/** Turn in place during the last `seconds` of the stop before the leg (short hops). */
export interface Pivot {
  fromDeg: number;
  toDeg: number;
  /** Signed turn from `fromDeg` to `toDeg` (positive = right), the same side an arc would use. */
  turnDeg: number;
  seconds: number;
}

export interface LegGeometry {
  from: GeoPoint;
  to: GeoPoint;
  arc: DepartureArc | null;
  pivot: Pivot | null;
  /** Start of the great-circle part: the arc exit, or `from`. */
  straightFrom: GeoPoint;
  arcKm: number;
  straightKm: number;
  totalKm: number;
  /** Heading at take-off. */
  departureHeadingDeg: number;
  /** Final course at `to`. */
  arrivalHeadingDeg: number;
}

export interface LegSample {
  position: GeoPoint;
  headingDeg: number;
  /** Lean in degrees, positive = right. */
  bankDeg: number;
}

const norm360 = (deg: number): number => {
  const n = ((deg % 360) + 360) % 360;
  return n === 360 ? 0 : n;
};

const normLon = (lon: number): number => ((((lon + 180) % 360) + 360) % 360) - 180;

/** Shortest signed turn from `from` to `to`, in (-180, 180]. */
function turnDeg(from: number, to: number): number {
  const d = ((((to - from + 180) % 360) + 360) % 360) - 180;
  return d === -180 ? 180 : d;
}

const smoothstep = (x: number): number => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

const isPole = (p: GeoPoint) => Math.abs(p.lat) === 90;

/** Bearing from `a` to `b` in [0, 360); poles handled like initialBearingDeg. */
const bearingDeg = (a: GeoPoint, b: GeoPoint) => initialBearingDeg(a, b);

/** Point `km` from `p` along `bearingDegrees`, longitude normalised. */
function move(p: GeoPoint, km: number, bearingDegrees: number): GeoPoint {
  const [lon, lat] = destination([p.lon, p.lat], km, bearingDegrees, { units: 'kilometers' })
    .geometry.coordinates as LngLat;
  return { lat, lon: normLon(lon) };
}

function arcPoint(arc: DepartureArc, theta: number): GeoPoint {
  return move(arc.center, arc.radiusKm, arc.startBearingDeg + (arc.turnSign * theta) / RAD);
}

/** Direction of travel at `point` on the arc: perpendicular to the radius, the turning way. */
function arcTangentDeg(arc: DepartureArc, point: GeoPoint): number {
  // turf's own bearing (not initialBearingDeg) keeps full precision near the centre.
  const toCenter = bearing([point.lon, point.lat], [arc.center.lon, arc.center.lat]);
  return norm360(toCenter - arc.turnSign * 90);
}

/** Length of the arc per radian of turn (small circle on the sphere). */
const arcKmPerRad = (radiusKm: number) => KM_PER_RADIAN * Math.sin(radiusKm / KM_PER_RADIAN);

/**
 * Turn angle where the arc's tangent first points at `to`, or null if none is found. `g(θ)` is the
 * remaining turn (signed towards the turning side): it starts at -|Δ| and rises to 0 at the exit.
 */
function exitAngle(arc: DepartureArc, to: GeoPoint, startTurnDeg: number): number | null {
  const g = (theta: number) => {
    const p = arcPoint(arc, theta);
    return arc.turnSign * turnDeg(bearingDeg(p, to), arcTangentDeg(arc, p));
  };
  let lo = 0;
  let gLo = -Math.abs(startTurnDeg);
  for (let theta = SCAN_STEP_RAD; theta <= 2 * Math.PI; theta += SCAN_STEP_RAD) {
    const gTheta = g(theta);
    // A crossing near zero is the exit; a jump from -180 to +180 is not.
    if (gLo < 0 && gTheta >= 0 && gTheta - gLo < 180) {
      let hi = theta;
      for (let i = 0; i < 60; i++) {
        const mid = (lo + hi) / 2;
        if (g(mid) < 0) lo = mid;
        else hi = mid;
      }
      return (lo + hi) / 2;
    }
    lo = theta;
    gLo = gTheta;
  }
  return null;
}

/** Final course arriving at `to` along the great circle from `from`. */
function finalCourseDeg(from: GeoPoint, to: GeoPoint): number {
  if (to.lat === 90) return 0;
  if (to.lat === -90) return 180;
  return norm360(bearingDeg(to, from) + 180);
}

/** Seconds since 25 Dec 00:00 UTC; year-independent (as in route/parse.ts). */
const relativeArrivalSeconds = (stop: Stop) =>
  -stop.utcOffsetMinutes * 60 + stop.arrivalOffsetSeconds;

/** Flight seconds of each leg (take-off to arrival); year-independent. */
function flightSeconds(route: Route): number[] {
  const out: number[] = [];
  let takeOff = -route.departureLocalMidnightOffsetMinutes * 60;
  for (const stop of route.stops) {
    const arrival = relativeArrivalSeconds(stop);
    out.push(arrival - takeOff);
    takeOff = arrival + route.dwellSeconds;
  }
  out.push(route.returnFlightSeconds);
  return out;
}

function straightLeg(
  from: GeoPoint,
  to: GeoPoint,
  departureHeadingDeg: number,
  arrivalHeadingDeg: number,
  pivot: Pivot | null,
): LegGeometry {
  const straightKm = greatCircleDistanceKm(from, to);
  return {
    from,
    to,
    arc: null,
    pivot,
    straightFrom: from,
    arcKm: 0,
    straightKm,
    totalKm: straightKm,
    departureHeadingDeg,
    arrivalHeadingDeg,
  };
}

function buildLeg(
  from: GeoPoint,
  to: GeoPoint,
  inHeading: number | null,
  seconds: number,
  dwellSeconds: number,
): LegGeometry {
  const legKm = greatCircleDistanceKm(from, to);
  if (legKm < MIN_LEG_KM) {
    const hold = inHeading ?? bearingDeg(from, to);
    return straightLeg(from, to, hold, hold, null);
  }
  const course = bearingDeg(from, to);
  const arrival = finalCourseDeg(from, to);
  if (inHeading === null) return straightLeg(from, to, course, arrival, null);
  const startTurn = turnDeg(inHeading, course);
  const pivotFor = (signedTurn: number): Pivot => ({
    fromDeg: norm360(inHeading),
    toDeg: course,
    turnDeg: signedTurn,
    // Smoothstep peaks at 1.5× the average rate, so this duration caps the peak at
    // MAX_TURN_DEG_PER_S. A route with a dwell under 9 s would cap the pivot at the dwell and
    // turn faster; route data uses 20 s.
    seconds: Math.min(dwellSeconds, (1.5 * Math.abs(signedTurn)) / MAX_TURN_DEG_PER_S),
  });
  if (startTurn === 0) return straightLeg(from, to, course, arrival, null);
  // A tiny course change needs no arc; a sub-second pivot keeps the heading exactly continuous.
  if (Math.abs(startTurn) < MIN_TURN_DEG) {
    return straightLeg(from, to, course, arrival, pivotFor(startTurn));
  }

  // Near-U-turns always go right, so rounding noise cannot flip the side.
  const turnSign: 1 | -1 = startTurn > 0 || Math.abs(startTurn) >= U_TURN_DEG ? 1 : -1;
  // Normally capped at ARC_MAX_RADIUS_KM; very fast legs get the radius that keeps the turn at
  // MAX_TURN_DEG_PER_S (still at most ARC_FRACTION of the leg).
  const speedKmPerS = legKm / seconds;
  // 10% margin: the curved path is a little longer than the great circle the speed is based on.
  const gentleRadiusKm = speedKmPerS / (0.9 * MAX_TURN_DEG_PER_S * RAD);
  const radiusKm = Math.min(
    ARC_FRACTION * legKm,
    ARC_HARD_MAX_RADIUS_KM,
    Math.max(ARC_MAX_RADIUS_KM, gentleRadiusKm),
  );
  const center = move(from, radiusKm, inHeading + turnSign * 90);
  const partial = {
    center,
    radiusKm,
    startBearingDeg: bearingDeg(center, from),
    turnSign,
    turnRad: 0,
  };
  const turnRad = exitAngle(partial, to, startTurn);
  if (turnRad !== null) {
    const arc: DepartureArc = { ...partial, turnRad };
    const straightFrom = arcPoint(arc, turnRad);
    const arcKm = arcKmPerRad(radiusKm) * turnRad;
    const straightKm = greatCircleDistanceKm(straightFrom, to);
    const totalKm = arcKm + straightKm;
    const arcSeconds = (seconds * arcKm) / totalKm;
    if (turnRad / RAD <= MAX_TURN_DEG_PER_S * arcSeconds) {
      return {
        from,
        to,
        arc,
        pivot: null,
        straightFrom,
        arcKm,
        straightKm,
        totalKm,
        departureHeadingDeg: norm360(inHeading),
        arrivalHeadingDeg: finalCourseDeg(straightFrom, to),
      };
    }
  }
  // Too quick for a gentle arc (or no tangent exit found): turn in place at the end of the stop.
  return straightLeg(from, to, course, arrival, pivotFor(turnSign * Math.abs(startTurn)));
}

const cache = new WeakMap<Route, readonly LegGeometry[]>();

/**
 * Leg geometry for a route, cached: `legs[i]` goes from home (i = 0) or stop i-1 to stop i;
 * `legs[stops.length]` is the flight home.
 */
export function legGeometries(route: Route): readonly LegGeometry[] {
  const cached = cache.get(route);
  if (cached) return cached;
  const points: GeoPoint[] = [
    { lat: route.home.lat, lon: route.home.lon },
    ...route.stops.map((s) => ({ lat: s.lat, lon: s.lon })),
    { lat: route.home.lat, lon: route.home.lon },
  ];
  const seconds = flightSeconds(route);
  const legs: LegGeometry[] = [];
  let inHeading: number | null = null;
  for (let i = 0; i < points.length - 1; i++) {
    const leg = buildLeg(
      points[i] as GeoPoint,
      points[i + 1] as GeoPoint,
      inHeading,
      seconds[i] as number,
      route.dwellSeconds,
    );
    legs.push(leg);
    inHeading = leg.arrivalHeadingDeg;
  }
  const frozen = Object.freeze(legs);
  cache.set(route, frozen);
  return frozen;
}

/** A pole has no longitude of its own: use the meridian of the leg next to it (research R6). */
function poleAware(point: GeoPoint, meridianFrom: GeoPoint): GeoPoint {
  return isPole(point)
    ? { lat: point.lat, lon: meridianFrom.lon }
    : { lat: point.lat, lon: point.lon };
}

function bankAt(arc: DepartureArc, theta: number): number {
  const total = arc.turnRad / RAD;
  const done = theta / RAD;
  const peak = MAX_BANK_DEG * Math.min(1, total / (2 * BANK_RAMP_DEG));
  return arc.turnSign * peak * smoothstep(Math.min(done, total - done) / BANK_RAMP_DEG);
}

/** Position, heading and bank `km` along the leg (clamped to the leg). */
export function sampleLeg(leg: LegGeometry, km: number): LegSample {
  if (Number.isNaN(km)) throw new RangeError('sampleLeg: km is NaN');
  if (km <= 0) {
    return {
      position: poleAware(leg.from, leg.to),
      headingDeg: leg.departureHeadingDeg,
      bankDeg: 0,
    };
  }
  if (km >= leg.totalKm) {
    return {
      position: poleAware(leg.to, leg.straightFrom),
      headingDeg: leg.arrivalHeadingDeg,
      bankDeg: 0,
    };
  }
  const { arc } = leg;
  if (arc && km < leg.arcKm) {
    const theta = km / arcKmPerRad(arc.radiusKm);
    const position = arcPoint(arc, theta);
    return { position, headingDeg: arcTangentDeg(arc, position), bankDeg: bankAt(arc, theta) };
  }
  const along = km - leg.arcKm;
  if (leg.straightKm < MIN_LEG_KM) {
    return {
      position: poleAware(leg.to, leg.straightFrom),
      headingDeg: leg.arrivalHeadingDeg,
      bankDeg: 0,
    };
  }
  const position = interpolateGreatCircle(leg.straightFrom, leg.to, along / leg.straightKm);
  // From a pole the great circle is the target's meridian; elsewhere face the stop.
  const headingDeg =
    leg.straightKm - along < 1e-6 ? leg.arrivalHeadingDeg : bearingDeg(position, leg.to);
  return { position, headingDeg, bankDeg: 0 };
}

/** Heading during a pivot at `progress` (0 = start, 1 = take-off), eased with smoothstep. */
export function pivotHeadingDeg(pivot: Pivot, progress: number): number {
  return norm360(pivot.fromDeg + pivot.turnDeg * smoothstep(progress));
}

/**
 * Points along the leg from its start up to `upToKm`: the arc in segments of at most
 * `ARC_SEGMENT_DEG` of turn at the default 100 km step (proportionally coarser for larger steps), then the
 * great circle at most `stepKm` apart; the last point is the sample at `upToKm`.
 */
export function densifyLegGeometry(leg: LegGeometry, upToKm: number, stepKm: number): LngLat[] {
  if (!(Number.isFinite(stepKm) && stepKm > 0)) {
    throw new RangeError(
      `densifyLegGeometry: stepKm must be a positive finite number, got ${String(stepKm)}`,
    );
  }
  const end = Math.min(Math.max(upToKm, 0), leg.totalKm);
  const toCoord = (p: GeoPoint): LngLat => [p.lon, p.lat];
  const points: LngLat[] = [toCoord(sampleLeg(leg, 0).position)];
  if (end <= 0) return points;
  const marks: number[] = [];
  if (leg.arcKm > 0) {
    // Turn per arc segment scales with the step, so coarse (low-quality) paths stay light.
    const turnDegrees = (leg.arc ? leg.arc.turnRad : 0) / RAD;
    const degPerSegment = (ARC_SEGMENT_DEG * stepKm) / DEFAULT_STEP_KM;
    const segments = Math.max(
      2,
      Math.ceil(leg.arcKm / stepKm),
      Math.ceil(turnDegrees / degPerSegment),
    );
    for (let k = 1; k <= segments; k++) marks.push((leg.arcKm * k) / segments);
  }
  const straightSegments = Math.max(1, Math.ceil(leg.straightKm / stepKm));
  for (let k = 1; k <= straightSegments; k++) {
    marks.push(leg.arcKm + (leg.straightKm * k) / straightSegments);
  }
  for (const km of marks) {
    if (km >= end) break;
    points.push(toCoord(sampleLeg(leg, km).position));
  }
  points.push(toCoord(sampleLeg(leg, end).position));
  return points;
}
