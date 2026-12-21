// Public API of @santa/core. See specs/001-santa-observer-mvp/contracts/santa-core-api.md.
export type { GeoPoint, Route, Stop, WorldPopulation } from './route/schema.ts';
export { MIN_FIRST_FLIGHT_SECONDS } from './route/schema.ts';
export { parseRoute, RouteValidationError } from './route/parse.ts';
export {
  arrivalUtc,
  departFromStopUtc,
  departureUtc,
  returnUtc,
  seasonYear,
} from './route/times.ts';
export {
  densifyLeg,
  greatCircleDistanceKm,
  initialBearingDeg,
  interpolateGreatCircle,
  unwrapLongitudes,
  type LngLat,
} from './geo/geo.ts';
export { getJourneyState, type JourneyPhase, type JourneyState } from './journey/state.ts';
export {
  AIR_DROP_ALTITUDE_FACTOR,
  AIR_DROP_SPEED_FACTOR,
  ALTITUDE_M_PER_KM,
  cruiseAltitudeM,
  flightReadout,
  GROUNDED,
  MAX_CRUISE_ALTITUDE_M,
  MAX_RAMP_SECONDS,
  MIN_CRUISE_ALTITUDE_M,
  type FlightInput,
  type FlightReadout,
  type LegWindow,
} from './journey/flight.ts';
export {
  ARC_FRACTION,
  ARC_HARD_MAX_RADIUS_KM,
  ARC_MAX_RADIUS_KM,
  densifyLegGeometry,
  legGeometries,
  MAX_BANK_DEG,
  MAX_TURN_DEG_PER_S,
  pivotHeadingDeg,
  sampleLeg,
  type DepartureArc,
  type LegGeometry,
  type LegSample,
  type Pivot,
} from './journey/leg.ts';
export {
  insideSpan,
  scaleStopGifts,
  spanOverlap,
  STOP_SHARE,
  type LandSpan,
} from './journey/gifts.ts';
export {
  DEFAULT_PATH_STEP_KM,
  remainingStopIndices,
  travelledPath,
  travelledPathParts,
  type TravelledPathParts,
} from './journey/path.ts';
export type { Clock } from './clock/types.ts';
export { createFixedClock } from './clock/fixed.ts';
export {
  createTrustedClock,
  type TrustedClock,
  type TrustedClockOptions,
} from './clock/trusted.ts';
export {
  DEFAULT_PREFERENCES,
  parseBringer,
  parsePreferences,
  serializePreferences,
  type Basemap,
  type View,
  type ViewPreferences,
} from './prefs/prefs.ts';
export { areaStatus, nearestStop, searchStops, type AreaStatus } from './location/location.ts';
export {
  createPreviewClock,
  PREVIEW_SPEEDS,
  type PreviewClock,
  type PreviewSpeed,
  type PreviewStatus,
} from './clock/preview.ts';
export {
  BETHLEHEM,
  BRINGERS,
  bringerRoute,
  JEZISEK_SHIFT_MINUTES,
  type Bringer,
} from './bringer/bringer.ts';
export {
  daylight,
  daylightAt,
  NIGHT_ELEVATION_DEG,
  sunElevationDeg,
  sunPosition,
  type SunPosition,
} from './sun/sun.ts';
export { SIDEREAL_DAY_MS, siderealAngleDeg } from './sky/sidereal.ts';
export type { Refreshment, RefreshmentKind } from './route/schema.ts';
export {
  AIR_DROP_PHASES,
  drinkWindow,
  durationOf,
  phaseAt,
  PIT_STOP_PHASES,
  type PhaseSpan,
  type RefreshmentPhase,
} from './refreshment/phases.ts';
export {
  airDropOnLeg,
  legPathFraction,
  pitStopOnLeg,
  refreshmentTimes,
  standPoints,
  startInLegMs,
  type RefreshmentTime,
  type StandPoint,
} from './refreshment/times.ts';
export {
  NO_REFRESHMENT,
  refreshmentState,
  type CurrentRefreshment,
  type RefreshmentState,
} from './refreshment/state.ts';
export {
  RUNTIME_DEFAULTS,
  RUNTIME_SETTING_NAMES,
  type RuntimeSettingName,
  type RuntimeSettings,
} from './deploy/runtimeDefaults.ts';
export * from './flyover/index.ts';
export type { Encounter } from './route/schema.ts';
export {
  ACT_START_SECONDS,
  ENCOUNTER_KINDS,
  ENCOUNTER_PHASES,
  ENCOUNTER_SECONDS,
  encounterPhaseAt,
  type EncounterKind,
  type EncounterPhase,
  type EncounterPhaseSpan,
} from './encounter/phases.ts';
export {
  encounterPoint,
  encounterTimes,
  type EncounterPoint,
  type EncounterTime,
} from './encounter/times.ts';
export {
  encounterState,
  NO_ENCOUNTER,
  type CurrentEncounter,
  type EncounterState,
} from './encounter/state.ts';
