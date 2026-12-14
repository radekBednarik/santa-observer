// Place data for the flyover readout and the map's geography names (specs/020 data-model.md).
// Generated from Natural Earth by packages/route-data/scripts/places.ts and committed.
import * as v from 'valibot';

const nonEmpty = v.pipe(v.string(), v.nonEmpty());
const longitude = v.pipe(v.number(), v.minValue(-180), v.maxValue(180));
const latitude = v.pipe(v.number(), v.minValue(-90), v.maxValue(90));
/** `[lon, lat]`. */
const lonLat = v.tuple([longitude, latitude]);
const position = v.pipe(v.array(v.number()), v.minLength(2));
const ring = v.pipe(v.array(position), v.minLength(4));

export const AREA_KINDS = ['continent', 'ocean', 'sea', 'lake', 'country', 'region'] as const;
export type AreaKind = (typeof AREA_KINDS)[number];

export const AreaSchema = v.strictObject({
  id: nonEmpty,
  kind: v.picklist(AREA_KINDS),
  name: nonEmpty,
  /** Countries only: the continent the country belongs to. */
  continent: v.optional(nonEmpty),
  /** Regions only: range, desert, plateau, ... */
  regionType: v.optional(nonEmpty),
  /** Where the map writes the name; absent for countries (the basemap names them). */
  label: v.optional(lonLat),
  areaKm2: v.pipe(v.number(), v.gtValue(0)),
  bbox: v.tuple([v.number(), v.number(), v.number(), v.number()]),
  /** MultiPolygon rings in lon/lat. */
  polygons: v.pipe(v.array(v.pipe(v.array(ring), v.minLength(1))), v.minLength(1)),
});

export const RiverSchema = v.strictObject({
  name: nonEmpty,
  lines: v.pipe(v.array(v.pipe(v.array(position), v.minLength(2))), v.minLength(1)),
});

export const LANDMARK_KINDS = ['natural', 'built'] as const;
export type LandmarkKind = (typeof LANDMARK_KINDS)[number];

export const MAX_FACT_LENGTH = 140;

export const LandmarkSchema = v.strictObject({
  id: nonEmpty,
  name: nonEmpty,
  country: nonEmpty,
  kind: v.picklist(LANDMARK_KINDS),
  at: lonLat,
  fact: v.pipe(v.string(), v.minLength(1), v.maxLength(MAX_FACT_LENGTH)),
});

export const PlaceDataSchema = v.strictObject({
  version: v.literal(1),
  areas: v.pipe(v.array(AreaSchema), v.minLength(1)),
  rivers: v.array(RiverSchema),
  landmarks: v.pipe(v.array(LandmarkSchema), v.minLength(50), v.maxLength(70)),
});

export type Area = Readonly<v.InferOutput<typeof AreaSchema>>;
export type River = Readonly<v.InferOutput<typeof RiverSchema>>;
export type Landmark = Readonly<v.InferOutput<typeof LandmarkSchema>>;
export type PlaceData = Readonly<v.InferOutput<typeof PlaceDataSchema>>;

export class PlacesValidationError extends Error {
  readonly path: string;

  constructor(path: string, reason: string) {
    super(`${path || '(root)'}: ${reason}`);
    this.name = 'PlacesValidationError';
    this.path = path;
  }
}

function checkUnique(ids: readonly string[], what: string, field: string): void {
  const seen = new Set<string>();
  ids.forEach((id, i) => {
    if (seen.has(id)) {
      throw new PlacesValidationError(`${field}.${String(i)}.id`, `duplicate ${what} id '${id}'`);
    }
    seen.add(id);
  });
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}

/** Validate place data. Throws PlacesValidationError naming the first bad field. */
export function parsePlaces(input: unknown): PlaceData {
  const result = v.safeParse(PlaceDataSchema, input);
  if (!result.success) {
    const [issue] = result.issues;
    throw new PlacesValidationError(v.getDotPath(issue) ?? '', issue.message);
  }
  checkUnique(
    result.output.areas.map((a) => a.id),
    'area',
    'areas',
  );
  checkUnique(
    result.output.landmarks.map((l) => l.id),
    'landmark',
    'landmarks',
  );
  return deepFreeze(result.output);
}
