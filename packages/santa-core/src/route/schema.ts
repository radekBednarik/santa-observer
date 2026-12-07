import * as v from 'valibot';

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
});

export type GeoPoint = v.InferOutput<typeof GeoPointSchema>;
export type Stop = v.InferOutput<typeof StopSchema>;
export type Route = v.InferOutput<typeof RouteSchema>;
export type WorldPopulation = v.InferOutput<typeof WorldPopulationSchema>;
