import * as v from 'valibot';
import { ENCOUNTER_KINDS, ENCOUNTER_SECONDS } from '../encounter/phases.ts';

/** Minimum seconds between departure from home and the first arrival (data-model.md). */
export const MIN_FIRST_FLIGHT_SECONDS = 600;

const int = (min: number, max: number) =>
  v.pipe(v.number(), v.integer(), v.minValue(min), v.maxValue(max));
const nonEmpty = v.pipe(v.string(), v.nonEmpty());
const latitude = v.pipe(v.number(), v.minValue(-90), v.maxValue(90));
const longitude = v.pipe(v.number(), v.minValue(-180), v.maxValue(180));

export const GeoPointSchema = v.strictObject({ lat: latitude, lon: longitude });

/** Mirrors `$defs.stop` in contracts/route.schema.json. */
export const StopSchema = v.strictObject({
  id: v.pipe(v.string(), v.regex(/^[a-z]{2}-[a-z0-9-]+$/, 'must match ^[a-z]{2}-[a-z0-9-]+$')),
  name: nonEmpty,
  country: nonEmpty,
  countryCode: v.pipe(v.string(), v.regex(/^[A-Z]{2}$/, 'must be ISO 3166-1 alpha-2')),
  lat: latitude,
  lon: longitude,
  timeZone: nonEmpty,
  utcOffsetMinutes: int(-720, 840),
  arrivalOffsetSeconds: int(0, 3540),
  gifts: v.pipe(v.number(), v.safeInteger(), v.minValue(0)),
});

const fraction = v.pipe(v.number(), v.minValue(0), v.maxValue(1));

/** Over-land stretch of a leg as fractions of its length, `[start, end)` (specs/007 R3). */
export const LandSpanSchema = v.pipe(
  v.tuple([fraction, fraction]),
  v.check(([start, end]) => start < end, 'span start must be before its end'),
);

/** World population the night's gifts add up to (specs/007 R1). */
export const WorldPopulationSchema = v.strictObject({
  count: v.pipe(v.number(), v.safeInteger(), v.minValue(1)),
  source: nonEmpty,
});

/** Elf and angel names of a pit-stop stand (specs/016): Santa's and Ježíšek's. */
export const StandNamesSchema = v.strictObject({ santa: nonEmpty, jezisek: nonEmpty });

/**
 * A planned refreshment (specs/016 data-model.md): a pit stop at a stand on the path of leg `leg`
 * at path fraction `at`, or an air drop starting there. Cross-field rules live in parse.ts.
 */
export const RefreshmentSchema = v.strictObject({
  id: v.pipe(v.string(), v.regex(/^rf-[a-z0-9-]+$/, 'must match ^rf-[a-z0-9-]+$')),
  kind: v.picklist(['pit-stop', 'air-drop']),
  leg: v.pipe(v.number(), v.integer(), v.minValue(1)),
  at: v.pipe(
    v.number(),
    v.check((n) => n > 0 && n < 1, 'must be strictly between 0 and 1'),
  ),
  durationSeconds: v.pipe(v.number(), v.integer(), v.minValue(1)),
  names: v.optional(StandNamesSchema),
  country: v.optional(nonEmpty),
  countryCode: v.optional(v.pipe(v.string(), v.regex(/^[A-Z]{2}$/, 'must be ISO 3166-1 alpha-2'))),
});

/**
 * A funny encounter (specs/024 data-model.md): starts at time fraction `at` of leg `leg`'s flight
 * and lasts ENCOUNTER_SECONDS. Cross-field rules live in parse.ts.
 */
export const EncounterSchema = v.strictObject({
  id: v.pipe(v.string(), v.regex(/^en-[0-9]{2}-[a-z]+$/, 'must match ^en-[0-9]{2}-[a-z]+$')),
  kind: v.picklist(ENCOUNTER_KINDS),
  leg: v.pipe(v.number(), v.integer(), v.minValue(1)),
  at: v.pipe(
    v.number(),
    v.check((n) => n > 0 && n < 1, 'must be strictly between 0 and 1'),
  ),
  durationSeconds: v.literal(ENCOUNTER_SECONDS),
  /** Which caption variant of the kind the panel shows. */
  caption: v.pipe(v.number(), v.integer(), v.minValue(0)),
  /** What lies below at its midpoint ("Sahara · Libya"), for the log. */
  place: nonEmpty,
});

/**
 * specs/001 contracts/route.schema.json (v1) plus the specs/007 v2 fields (data-model.md "Route
 * (schema version 2)"). Cross-field rules live in parse.ts.
 */
export const RouteSchema = v.strictObject({
  schemaVersion: v.literal(2),
  routeVersion: v.pipe(v.string(), v.regex(/^\d{4}\.\d+$/, 'must match YYYY.N')),
  home: GeoPointSchema,
  departureLocalMidnightOffsetMinutes: int(-720, 840),
  dwellSeconds: int(1, 120),
  returnFlightSeconds: int(600, 7200),
  stops: v.pipe(v.array(StopSchema), v.minLength(200), v.maxLength(400)),
  attribution: nonEmpty,
  worldPopulation: WorldPopulationSchema,
  /** One list per leg: leg k flies into stop k; the last list is the flight home. */
  landSpans: v.array(v.array(LandSpanSchema)),
  /**
   * Minutes the whole schedule runs earlier than Santa's local-midnight one (specs/012: Ježíšek
   * comes on Christmas Eve evening). Never in route.json; set by `bringerRoute`.
   */
  scheduleShiftMinutes: v.optional(int(0, 720)),
  /** Eggnog refreshments in leg order (specs/016); absent means none. */
  refreshments: v.optional(v.array(RefreshmentSchema)),
  /** Funny encounters in time order (specs/024); absent means none. */
  encounters: v.optional(v.array(EncounterSchema)),
});

export type GeoPoint = v.InferOutput<typeof GeoPointSchema>;
export type Stop = v.InferOutput<typeof StopSchema>;
export type Route = v.InferOutput<typeof RouteSchema>;
export type Refreshment = v.InferOutput<typeof RefreshmentSchema>;
export type RefreshmentKind = Refreshment['kind'];
export type Encounter = v.InferOutput<typeof EncounterSchema>;
export type WorldPopulation = v.InferOutput<typeof WorldPopulationSchema>;
