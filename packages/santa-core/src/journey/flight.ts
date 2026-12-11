// Speed and altitude readouts (specs/017 research R2, R3): storytelling values derived from the
// leg's timing. The map keeps its even per-leg movement; only the numbers ease up and down.
import { AIR_DROP_PHASES } from '../refreshment/phases.ts';

export interface FlightReadout {
  readonly speedKmh: number;
  readonly altitudeM: number;
}

/** Parked, before departure or after return. */
export const GROUNDED: FlightReadout = Object.freeze({ speedKmh: 0, altitudeM: 0 });

/** Longest climb, descent or speed ramp (FR-006). */
export const MAX_RAMP_SECONDS = 120;
/** A ramp never takes more than this share of its flight part, so climb and descent both fit. */
const MAX_RAMP_SHARE = 1 / 3;
export const ALTITUDE_M_PER_KM = 10;
export const MIN_CRUISE_ALTITUDE_M = 300;
export const MAX_CRUISE_ALTITUDE_M = 10_000;
/** Share of cruise held while the air-drop basket is down (FR-007). */
export const AIR_DROP_SPEED_FACTOR = 0.6;
export const AIR_DROP_ALTITUDE_FACTOR = 0.7;

/** The dip eases in over the helper's fly-in and out over its fly-away. */
const DIP_IN_MS = (AIR_DROP_PHASES[0]?.seconds ?? 0) * 1000;
const DIP_OUT_MS = (AIR_DROP_PHASES.at(-1)?.seconds ?? 0) * 1000;

/** A window inside the leg, in ms after its take-off. */
export interface LegWindow {
  startMs: number;
  durationMs: number;
}

export interface FlightInput {
  /** Length of the leg's flight path (leg.totalKm). */
  legKm: number;
  /** Take-off to arrival, including a pit stop's parked time. */
  legMs: number;
  /** Time since take-off. */
  elapsedMs: number;
  /** Parked window of the leg's pit stop, if it has one. */
  pit?: LegWindow;
  /** The leg's air drop, if it has one. */
  airDrop?: LegWindow;
}

/** Ease-in-ease-out (smoothstep) on a clamped 0..1 input. */
function ease(x: number): number {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
}

/** 0 at both ends of a flight part, 1 at cruise. */
function envelope(t: number, partMs: number): number {
  const rampMs = Math.min(MAX_RAMP_SECONDS * 1000, partMs * MAX_RAMP_SHARE);
  if (rampMs <= 0) return 0;
  return Math.min(ease(t / rampMs), ease((partMs - t) / rampMs));
}

/** 0 outside the air drop, 1 while the basket is down. */
function dip(airDrop: LegWindow | undefined, elapsedMs: number): number {
  if (!airDrop) return 0;
  const s = elapsedMs - airDrop.startMs;
  if (s <= 0 || s >= airDrop.durationMs) return 0;
  return Math.min(ease(s / DIP_IN_MS), ease((airDrop.durationMs - s) / DIP_OUT_MS));
}

export function cruiseAltitudeM(legKm: number): number {
  return Math.min(
    MAX_CRUISE_ALTITUDE_M,
    Math.max(MIN_CRUISE_ALTITUDE_M, ALTITUDE_M_PER_KM * legKm),
  );
}

export function flightReadout(input: FlightInput): FlightReadout {
  const { legKm, legMs, elapsedMs, pit, airDrop } = input;
  if (!(legMs > 0) || !(elapsedMs > 0) || elapsedMs >= legMs) return GROUNDED;
  const parkedMs = pit?.durationMs ?? 0;
  const flownMs = legMs - parkedMs;
  if (!(flownMs > 0)) return GROUNDED;

  // The flight part around `elapsedMs`: the whole leg, or one side of the pit stop.
  let partStart = 0;
  let partEnd = legMs;
  if (pit) {
    const pitEnd = pit.startMs + pit.durationMs;
    if (elapsedMs >= pit.startMs && elapsedMs <= pitEnd) return GROUNDED;
    if (elapsedMs < pit.startMs) partEnd = pit.startMs;
    else partStart = pitEnd;
  }
  const shape = envelope(elapsedMs - partStart, partEnd - partStart);
  const d = dip(airDrop, elapsedMs);
  const cruiseSpeed = Math.max(0, legKm) / (flownMs / 3_600_000);
  return {
    speedKmh: cruiseSpeed * Math.min(shape, 1 - (1 - AIR_DROP_SPEED_FACTOR) * d),
    altitudeM: cruiseAltitudeM(legKm) * Math.min(shape, 1 - (1 - AIR_DROP_ALTITUDE_FACTOR) * d),
  };
}
