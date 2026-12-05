/**
 * Synthetic, schema-valid route for tests (T011).
 *
 * - 200 stops spread across UTC offsets from +840 (UTC+14) to -660 (UTC-11).
 * - Includes an antimeridian leg (Samoa +13 -> Fiji +12) and a high-latitude stop
 *   (Longyearbyen, 78.2°N). The journey starts at the North Pole.
 * - Arrivals are strictly increasing: each offset group's arrivals fit inside
 *   `min(57 min, time until the next group's midnight - 1 min)` (research.md R7).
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
  schemaVersion: 1;
  routeVersion: string;
  home: { lat: number; lon: number };
  departureLocalMidnightOffsetMinutes: number;
  dwellSeconds: number;
  returnFlightSeconds: number;
  stops: FixtureStop[];
  attribution: string;
}

export interface RouteFixtureOptions {
  /** Shallow overrides for top-level route fields. */
  route?: Partial<Omit<FixtureRoute, 'stops'>>;
  /** Transform the generated stops (e.g. to inject invalid values). */
  stops?: (stops: FixtureStop[]) => FixtureStop[];
}

/** Offsets in minutes, in visit order (east to west), with the number of stops per group. */
const GROUPS: readonly (readonly [offset: number, count: number])[] = [
  [840, 4],
  [780, 5],
  [765, 2],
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
  [0, 12],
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
const GROUP_START_SECONDS = 30;

/** Real places pinned into specific groups: [offset, index in group, stop]. */
const PINNED: readonly (readonly [
  number,
  number,
  Omit<FixtureStop, 'utcOffsetMinutes' | 'arrivalOffsetSeconds'>,
])[] = [
  [
    780,
    4,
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

function syntheticStop(
  offset: number,
  index: number,
  globalIndex: number,
): Omit<FixtureStop, 'utcOffsetMinutes' | 'arrivalOffsetSeconds'> {
  // Longitude roughly matches the offset; stops in a group step south in small increments
  // so legs stay short (keeps the continuity property realistic).
  const baseLon = wrapLon(offset / 4);
  return {
    id: `zz-stop-${String(globalIndex).padStart(3, '0')}`,
    name: `Stop ${String(globalIndex)}`,
    country: 'Testland',
    countryCode: 'ZZ',
    lat: 55 - index * 6,
    lon: wrapLon(baseLon - index * 0.5),
    timeZone: 'Etc/Unknown',
    gifts: 1000 + globalIndex * 37,
  };
}

function buildStops(): FixtureStop[] {
  const stops: FixtureStop[] = [];
  let globalIndex = 0;

  GROUPS.forEach(([offset, count], groupIndex) => {
    const next = GROUPS[groupIndex + 1];
    const minutesToNext = next ? offset - next[0] : 60;
    const windowEnd = Math.min(MAX_WINDOW_SECONDS, minutesToNext * 60 - 60);
    const start = groupIndex === 0 ? FIRST_ARRIVAL_SECONDS : GROUP_START_SECONDS;
    const step = count > 1 ? Math.floor((windowEnd - start) / (count - 1)) : 0;

    for (let i = 0; i < count; i++) {
      const pinned = PINNED.find(([o, idx]) => o === offset && idx === i);
      const base = pinned ? pinned[2] : syntheticStop(offset, i, globalIndex);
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
  const stops = buildStops();
  return {
    schemaVersion: 1,
    routeVersion: '2026.1',
    home: { lat: 90, lon: 0 },
    departureLocalMidnightOffsetMinutes: 840,
    dwellSeconds: 20,
    returnFlightSeconds: 3600,
    attribution: 'Synthetic test data',
    ...options.route,
    stops: options.stops ? options.stops(stops) : stops,
  };
}
