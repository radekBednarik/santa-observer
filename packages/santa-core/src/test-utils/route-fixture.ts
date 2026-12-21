/**
 * Synthetic, schema-valid route for tests (T011).
 *
 * - 200 stops spread across UTC offsets from +840 (UTC+14) to -660 (UTC-11).
 * - Includes a consecutive antimeridian leg (Apia, Samoa +13 -> Suva, Fiji +12) and a
 *   high-latitude stop (Longyearbyen, 78.2°N). The journey starts at the North Pole.
 * - Arrivals are strictly increasing: each offset group's arrivals fit inside
 *   `min(57 min, time until the next group's midnight - 1 min)` (research.md R7).
 * - Geometry is realistic enough for continuity tests: latitudes snake (alternate sweep
 *   direction per group) so consecutive groups connect, and every group starts at least
 *   300 s after its local midnight, leaving time for the hop from the previous group.
 *
 * The shape mirrors contracts/route.schema.json. It is a plain JSON-like object so tests can
 * feed it to `parseRoute` and mutate it to produce invalid inputs.
 */

export interface FixtureStop {
  id: string;
  name: string;
  country: string;
  countryCode: string;
  lat: number;
  lon: number;
  timeZone: string;
  utcOffsetMinutes: number;
  arrivalOffsetSeconds: number;
  gifts: number;
}

export interface FixtureRoute {
  schemaVersion: 2;
  routeVersion: string;
  home: { lat: number; lon: number };
  departureLocalMidnightOffsetMinutes: number;
  dwellSeconds: number;
  returnFlightSeconds: number;
  stops: FixtureStop[];
  attribution: string;
  worldPopulation: { count: number; source: string };
  landSpans: [number, number][][];
  refreshments?: FixtureRefreshment[];
  encounters?: FixtureEncounter[];
}

export interface FixtureEncounter {
  id: string;
  kind: 'jets' | 'ufo' | 'parallel' | 'stork' | 'station' | 'geese' | 'balloons';
  leg: number;
  at: number;
  durationSeconds: number;
  caption: number;
  place: string;
}

export interface FixtureRefreshment {
  id: string;
  kind: 'pit-stop' | 'air-drop';
  leg: number;
  at: number;
  durationSeconds: number;
  names?: { santa: string; jezisek: string };
  country?: string;
  countryCode?: string;
}

export interface RouteFixtureOptions {
  /** Shallow overrides for top-level route fields. */
  route?: Partial<Omit<FixtureRoute, 'stops'>>;
  /** Multiply every group's stop count (e.g. 2 gives 400 stops). Default 1. */
  countMultiplier?: number;
  /** Transform the generated stops (e.g. to inject invalid values). */
  stops?: (stops: FixtureStop[]) => FixtureStop[];
  /**
   * Over-land spans per leg (`legCount` = stops + 1). Default: no land, and the world population
   * equals the stop total, so the counter only moves at arrivals (as before specs/007).
   */
  landSpans?: (legCount: number) => [number, number][][];
  /** Gifts delivered in flight over land (world population = stop total + this). Default 0. */
  flightGifts?: number;
}

/** Offsets in minutes, in visit order (east to west), with the number of stops per group. */
const GROUPS: readonly (readonly [offset: number, count: number])[] = [
  [840, 4],
  [780, 5],
  [720, 7],
  [660, 6],
  [630, 3],
  [600, 7],
  [570, 4],
  [540, 7],
  [480, 9],
  [420, 8],
  [390, 3],
  [360, 6],
  [345, 2],
  [330, 7],
  [300, 7],
  [270, 3],
  [240, 6],
  [210, 3],
  [180, 8],
  [120, 11],
  [60, 13],
  [0, 14],
  [-60, 5],
  [-120, 3],
  [-180, 8],
  [-210, 2],
  [-240, 7],
  [-300, 8],
  [-360, 7],
  [-420, 5],
  [-480, 5],
  [-540, 2],
  [-570, 1],
  [-600, 2],
  [-660, 2],
];

const MAX_WINDOW_SECONDS = 57 * 60;
const FIRST_ARRIVAL_SECONDS = 600; // MIN_FIRST_FLIGHT_SECONDS after departure
const GROUP_START_SECONDS = 300;
const LAT_NORTH = 50;
const LAT_SOUTH = -20;

/**
 * Real places pinned into specific groups: [offset, index in group (-1 = last), stop].
 * Apia is the last stop at UTC+13 and Suva the first at UTC+12, so they are consecutive and the
 * leg between them crosses the antimeridian (about 1,300 km).
 */
const PINNED: readonly (readonly [
  number,
  number,
  Omit<FixtureStop, 'utcOffsetMinutes' | 'arrivalOffsetSeconds'>,
])[] = [
  [
    780,
    -1,
    {
      id: 'ws-apia',
      name: 'Apia',
      country: 'Samoa',
      countryCode: 'WS',
      lat: -13.8333,
      lon: -171.7667,
      timeZone: 'Pacific/Apia',
      gifts: 8000,
    },
  ],
  [
    720,
    0,
    {
      id: 'fj-suva',
      name: 'Suva',
      country: 'Fiji',
      countryCode: 'FJ',
      lat: -18.1416,
      lon: 178.4419,
      timeZone: 'Pacific/Fiji',
      gifts: 18000,
    },
  ],
  [
    60,
    0,
    {
      id: 'sj-longyearbyen',
      name: 'Longyearbyen',
      country: 'Svalbard and Jan Mayen',
      countryCode: 'SJ',
      lat: 78.2232,
      lon: 15.6267,
      timeZone: 'Arctic/Longyearbyen',
      gifts: 500,
    },
  ],
];

function wrapLon(lon: number): number {
  return ((((lon + 180) % 360) + 360) % 360) - 180;
}

/**
 * Synthetic stop placement. Longitude follows the offset (15° per hour). Latitude sweeps
 * between LAT_NORTH and LAT_SOUTH, alternating direction per group, so the last stop of one
 * group is near the first stop of the next.
 */
function syntheticStop(
  offset: number,
  groupIndex: number,
  index: number,
  count: number,
  globalIndex: number,
): Omit<FixtureStop, 'utcOffsetMinutes' | 'arrivalOffsetSeconds'> {
  const progress = count > 1 ? index / (count - 1) : 0;
  const southward = groupIndex % 2 === 0;
  const lat = southward
    ? LAT_NORTH + (LAT_SOUTH - LAT_NORTH) * progress
    : LAT_SOUTH + (LAT_NORTH - LAT_SOUTH) * progress;
  return {
    id: `zz-stop-${String(globalIndex).padStart(3, '0')}`,
    name: `Stop ${String(globalIndex)}`,
    country: 'Testland',
    countryCode: 'ZZ',
    lat: Math.round(lat * 1000) / 1000,
    lon: wrapLon(offset / 4 - index * 0.2),
    timeZone: 'Etc/Unknown',
    gifts: 1000 + globalIndex * 37,
  };
}

function buildStops(countMultiplier: number): FixtureStop[] {
  const stops: FixtureStop[] = [];
  let globalIndex = 0;

  GROUPS.forEach(([offset, baseCount], groupIndex) => {
    const count = baseCount * countMultiplier;
    const next = GROUPS[groupIndex + 1];
    const minutesToNext = next ? offset - next[0] : 60;
    const windowEnd = Math.min(MAX_WINDOW_SECONDS, minutesToNext * 60 - 60);
    const start = groupIndex === 0 ? FIRST_ARRIVAL_SECONDS : GROUP_START_SECONDS;
    const step = count > 1 ? Math.floor((windowEnd - start) / (count - 1)) : 0;

    for (let i = 0; i < count; i++) {
      const pinned = PINNED.find(
        ([o, idx]) => o === offset && (idx === i || (idx === -1 && i === count - 1)),
      );
      const base = pinned ? pinned[2] : syntheticStop(offset, groupIndex, i, count, globalIndex);
      stops.push({
        ...base,
        utcOffsetMinutes: offset,
        arrivalOffsetSeconds: start + i * step,
      });
      globalIndex++;
    }
  });

  return stops;
}

export function buildRouteFixture(options: RouteFixtureOptions = {}): FixtureRoute {
  const built = buildStops(options.countMultiplier ?? 1);
  const stops = options.stops ? options.stops(built) : built;
  const stopGifts = stops.reduce((sum, stop) => sum + stop.gifts, 0);
  const legCount = stops.length + 1;
  return {
    schemaVersion: 2,
    routeVersion: '2026.1',
    home: { lat: 90, lon: 0 },
    departureLocalMidnightOffsetMinutes: 840,
    dwellSeconds: 20,
    returnFlightSeconds: 3600,
    attribution: 'Synthetic test data',
    worldPopulation: {
      count: stopGifts + (options.flightGifts ?? 0),
      source: 'Synthetic test figure',
    },
    landSpans: options.landSpans
      ? options.landSpans(legCount)
      : Array.from({ length: legCount }, () => []),
    ...options.route,
    stops,
  };
}

/** Flight seconds of leg `leg` (1..stops-1): arrival at stop `leg` minus departure from the one before. */
export function fixtureLegFlightSeconds(route: FixtureRoute, leg: number): number {
  const rel = (stop: FixtureStop) => -stop.utcOffsetMinutes * 60 + stop.arrivalOffsetSeconds;
  return (
    rel(route.stops[leg] as FixtureStop) -
    rel(route.stops[leg - 1] as FixtureStop) -
    route.dwellSeconds
  );
}

export interface RefreshmentFixture {
  route: FixtureRoute;
  /** Leg with a pit stop at its middle (all land). */
  pitLeg: number;
  /** Leg with an air drop starting at a quarter of it (all water). */
  dropLeg: number;
}

/**
 * The fixture with land on every leg except `dropLeg`, in-flight gifts, a pit stop at the middle of
 * the first leg of at least 400 s and an air drop on the next leg of at least 400 s (specs/016).
 */
export function buildRefreshmentFixture(): RefreshmentFixture {
  const plain = buildRouteFixture();
  const long: number[] = [];
  for (let k = 1; k < plain.stops.length; k++) {
    if (fixtureLegFlightSeconds(plain, k) >= 400) long.push(k);
  }
  const [pitLeg, dropLeg] = long as [number, number];
  const route = buildRouteFixture({
    flightGifts: 1_000_000,
    landSpans: (n) => Array.from({ length: n }, (_, i) => (i === dropLeg ? [] : [[0, 1]])),
  });
  route.refreshments = [
    {
      id: 'rf-pit',
      kind: 'pit-stop',
      leg: pitLeg,
      at: 0.5,
      durationSeconds: 180,
      names: { santa: "Jingle's Eggnog Shack", jezisek: "Gabriel's Cocoa Corner" },
      country: 'Testland',
      countryCode: 'ZZ',
    },
    { id: 'rf-drop', kind: 'air-drop', leg: dropLeg, at: 0.25, durationSeconds: 120 },
  ];
  return { route, pitLeg, dropLeg };
}

export interface EncounterFixture extends RefreshmentFixture {
  /** Legs carrying the seven encounters, in kind order (jets ... balloons), each at 0.3. */
  encounterLegs: number[];
}

/**
 * The refreshment fixture plus one encounter of every kind (specs/024), each starting at 0.3 of a
 * leg of at least 400 s other than the pit-stop and air-drop legs.
 */
export function buildEncounterFixture(): EncounterFixture {
  const base = buildRefreshmentFixture();
  const { route } = base;
  const legs: number[] = [];
  for (let k = 1; k < route.stops.length && legs.length < 7; k++) {
    if (k === base.pitLeg || k === base.dropLeg) continue;
    if (fixtureLegFlightSeconds(route, k) >= 400) legs.push(k);
  }
  const kinds = ['jets', 'ufo', 'parallel', 'stork', 'station', 'geese', 'balloons'] as const;
  route.encounters = kinds.map((kind, i) => ({
    id: `en-${String(i + 1).padStart(2, '0')}-${kind}`,
    kind,
    leg: legs[i] as number,
    at: 0.3,
    durationSeconds: 120,
    caption: i % 3,
    place: 'Testland',
  }));
  return { ...base, encounterLegs: legs };
}
