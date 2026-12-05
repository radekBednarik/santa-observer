/**
 * Route generator (T025, research.md R7).
 *
 *   pnpm --filter @santa/route-data generate [year]
 *
 * Downloads GeoNames cities1000 + countryInfo (CC BY 4.0) into .cache/, selects ~300 stops
 * (every capital, every inhabited UTC offset, then the most populous well-separated cities),
 * schedules them by local midnight and writes data/route.json + data/route-meta.json.
 * Requires the `unzip` CLI. Output is deterministic for a given year and source snapshot.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { greatCircleDistanceKm, parseRoute, type GeoPoint, type Stop } from '@santa/core';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CACHE = `${ROOT}.cache`;
const DATA = `${ROOT}data`;
const GEONAMES = 'https://download.geonames.org/export/dump';

const TARGET_STOPS = 340;
/** Each inhabited offset gets up to this many well-separated cities before the global fill. */
const MIN_CITIES_PER_OFFSET = 3;
const MIN_SEPARATION_KM = 100;
const DEPARTURE_OFFSET_MINUTES = 840;
const FIRST_ARRIVAL_SECONDS = 600; // MIN_FIRST_FLIGHT_SECONDS
const GROUP_START_SECONDS = 120;
const MAX_WINDOW_END_SECONDS = 57 * 60;
const MIN_GAP_SECONDS = 25; // > dwellSeconds + 1
/** Hops between offset groups get at least this much flight time (keeps continuity < 50 km/s). */
const MAX_HOP_SPEED_KMS = 40;
const MAX_LEG_SPEED_KMS = 50;
const DWELL_SECONDS = 20;
const RETURN_FLIGHT_SECONDS = 3600;
/** Line Islands (UTC+14) and UTC-11 settlements that must be on the route. */
const FORCED_TIME_ZONES = ['Pacific/Kiritimati', 'Pacific/Pago_Pago', 'Pacific/Niue'];
const NORTH_POLE: GeoPoint = { lat: 90, lon: 0 };

interface City extends GeoPoint {
  geonameId: string;
  name: string;
  asciiName: string;
  featureCode: string;
  countryCode: string;
  population: number;
  timeZone: string;
  utcOffsetMinutes: number;
}

async function download(file: string): Promise<string> {
  const path = `${CACHE}/${file}`;
  if (!existsSync(path)) {
    console.log(`Downloading ${file} ...`);
    const response = await fetch(`${GEONAMES}/${file}`, {
      headers: { 'User-Agent': 'santa-observer-route-generator' },
    });
    if (!response.ok) throw new Error(`GET ${file}: HTTP ${String(response.status)}`);
    writeFileSync(path, Buffer.from(await response.arrayBuffer()));
  }
  return path;
}

const offsetCache = new Map<string, number | null>();

/**
 * UTC offset sampled at 24 Dec 12:00 UTC of `year`, or null if unknown. Every zone's local
 * midnight of 25 Dec falls between 24 Dec 10:00 and 25 Dec 12:00 UTC, and no zone changes its
 * offset in that span, so this is the offset in force at Santa's visit.
 */
function utcOffsetMinutes(timeZone: string, year: number): number | null {
  const key = `${timeZone}|${String(year)}`;
  if (offsetCache.has(key)) return offsetCache.get(key) ?? null;
  let result: number | null = null;
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      timeZoneName: 'longOffset',
    }).formatToParts(new Date(Date.UTC(year, 11, 24, 12)));
    const name = parts.find((p) => p.type === 'timeZoneName')?.value ?? '';
    const match = /^GMT(?:([+-])(\d{2}):(\d{2}))?$/.exec(name);
    if (match) {
      result = match[1]
        ? (match[1] === '-' ? -1 : 1) * (Number(match[2]) * 60 + Number(match[3]))
        : 0;
    }
  } catch {
    result = null;
  }
  offsetCache.set(key, result);
  return result;
}

function readCities(path: string, year: number): City[] {
  const cities: City[] = [];
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    const f = line.split('\t');
    if (f.length < 19) continue;
    const population = Number(f[14]);
    const timeZone = f[17] ?? '';
    const offset = utcOffsetMinutes(timeZone, year);
    if (offset === null || offset < -720 || offset > 840) continue;
    cities.push({
      geonameId: f[0] ?? '',
      name: f[1] ?? '',
      asciiName: f[2] ?? '',
      lat: Number(f[4]),
      lon: Number(f[5]),
      featureCode: f[7] ?? '',
      countryCode: f[8] ?? '',
      population: Number.isFinite(population) ? population : 0,
      timeZone,
      utcOffsetMinutes: offset,
    });
  }
  return cities;
}

function readCountryNames(path: string): Map<string, string> {
  const names = new Map<string, string>();
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    if (line.startsWith('#') || !line.trim()) continue;
    const f = line.split('\t');
    if (f[0] && f[4]) names.set(f[0], f[4]);
  }
  return names;
}

const byPopulation = (a: City, b: City) =>
  b.population - a.population || a.geonameId.localeCompare(b.geonameId);

function selectCities(cities: City[]): { selected: City[]; capitals: City[] } {
  const selected = new Map<string, City>();
  const add = (city: City) => selected.set(city.geonameId, city);

  const capitals = cities.filter((c) => c.featureCode === 'PPLC').sort(byPopulation);
  capitals.forEach(add);

  for (const timeZone of FORCED_TIME_ZONES) {
    const best = cities
      .filter((c) => c.timeZone === timeZone && c.population > 0)
      .sort(byPopulation)[0];
    if (best) add(best);
  }

  const isWellSeparated = (city: City) =>
    ![...selected.values()].some((s) => greatCircleDistanceKm(s, city) < MIN_SEPARATION_KM);

  // Every inhabited offset gets up to MIN_CITIES_PER_OFFSET cities (its most populous
  // well-separated ones), so no time zone looks empty (e.g. the US West Coast at UTC-8).
  const inhabited = [
    ...new Set(cities.filter((c) => c.population > 0).map((c) => c.utcOffsetMinutes)),
  ];
  for (const offset of inhabited) {
    const inOffset = cities.filter((c) => c.utcOffsetMinutes === offset).sort(byPopulation);
    for (const city of inOffset) {
      const count = [...selected.values()].filter((c) => c.utcOffsetMinutes === offset).length;
      if (count >= MIN_CITIES_PER_OFFSET) break;
      if (!selected.has(city.geonameId) && city.population > 0 && isWellSeparated(city)) add(city);
    }
  }

  // Fill with the most populous cities that are not near an already selected stop.
  for (const city of [...cities].sort(byPopulation)) {
    if (selected.size >= TARGET_STOPS) break;
    if (!selected.has(city.geonameId) && isWellSeparated(city)) add(city);
  }

  return { selected: [...selected.values()], capitals };
}

/** Greedy nearest-neighbour order, starting nearest to where Santa comes from. */
function orderGroup(group: City[], from: GeoPoint): City[] {
  const remaining = [...group];
  const ordered: City[] = [];
  let current = from;
  while (remaining.length > 0) {
    let bestIndex = 0;
    let bestDistance = Number.POSITIVE_INFINITY;
    remaining.forEach((city, i) => {
      const d = greatCircleDistanceKm(current, city);
      if (d < bestDistance) {
        bestDistance = d;
        bestIndex = i;
      }
    });
    const [next] = remaining.splice(bestIndex, 1);
    if (!next) break;
    ordered.push(next);
    current = next;
  }
  return ordered;
}

/**
 * Arrival offsets within a group: at least MIN_GAP_SECONDS apart, with the spare time spread in
 * proportion to leg length so Santa's speed is roughly even.
 */
function scheduleGroup(ordered: City[], start: number, end: number): number[] {
  if (start > end) {
    throw new Error(
      `Group at offset ${String(ordered[0]?.utcOffsetMinutes)} cannot start at ${String(start)} s, after its window ends (${String(end)} s)`,
    );
  }
  if (ordered.length === 1) return [start];
  const hops = ordered.slice(1).map((city, i) => greatCircleDistanceKm(ordered[i] as City, city));
  const spare = end - start - MIN_GAP_SECONDS * hops.length;
  if (spare < 0)
    throw new Error(`Too many stops (${String(ordered.length)}) for one offset window`);
  const totalKm = hops.reduce((a, b) => a + b, 0);
  const times = [start];
  let cumulative = start;
  hops.forEach((km) => {
    cumulative += MIN_GAP_SECONDS + (totalKm > 0 ? (spare * km) / totalKm : spare / hops.length);
    times.push(Math.floor(cumulative));
  });
  return times;
}

function slug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

async function main(): Promise<void> {
  const year = Number(process.argv[2] ?? new Date().getUTCFullYear());
  if (!Number.isInteger(year)) throw new Error(`Invalid year: ${String(process.argv[2])}`);
  mkdirSync(CACHE, { recursive: true });
  mkdirSync(DATA, { recursive: true });

  const zip = await download('cities1000.zip');
  const countryInfo = await download('countryInfo.txt');
  execFileSync('unzip', ['-o', '-q', zip, '-d', CACHE]);

  const cities = readCities(`${CACHE}/cities1000.txt`, year);
  const countries = readCountryNames(countryInfo);
  const { selected, capitals } = selectCities(cities);

  const offsets = [...new Set(selected.map((c) => c.utcOffsetMinutes))].sort((a, b) => b - a);
  if (offsets[0] !== DEPARTURE_OFFSET_MINUTES) {
    throw new Error(`No stop at UTC+14 (first offset is ${String(offsets[0])})`);
  }

  const usedIds = new Set<string>();
  const idOf = new Map<string, string>();
  const stops: Stop[] = [];
  let previous = NORTH_POLE;
  // Seconds relative to 25 Dec 00:00 UTC at which Santa can leave `previous`.
  let previousLeaves = -DEPARTURE_OFFSET_MINUTES * 60;

  offsets.forEach((offset, groupIndex) => {
    const group = selected.filter((c) => c.utcOffsetMinutes === offset);
    const ordered = orderGroup(group, previous);
    const next = offsets[groupIndex + 1];
    const end = Math.min(
      MAX_WINDOW_END_SECONDS,
      next === undefined ? Infinity : (offset - next) * 60 - 60,
    );
    const first = ordered[0];
    if (!first) return;
    // Start late enough that the hop from the previous group stays under MAX_HOP_SPEED_KMS.
    const groupMidnight = -offset * 60;
    const earliest =
      previousLeaves + Math.ceil(greatCircleDistanceKm(previous, first) / MAX_HOP_SPEED_KMS);
    const start = Math.max(
      groupIndex === 0 ? FIRST_ARRIVAL_SECONDS : GROUP_START_SECONDS,
      earliest - groupMidnight,
    );
    const times = scheduleGroup(ordered, start, end);

    ordered.forEach((city, i) => {
      const base = `${city.countryCode.toLowerCase()}-${slug(city.asciiName) || city.geonameId}`;
      let id = base;
      for (let n = 2; usedIds.has(id); n++) id = `${base}-${String(n)}`;
      usedIds.add(id);
      idOf.set(city.geonameId, id);
      stops.push({
        id,
        name: city.name,
        country: countries.get(city.countryCode) ?? city.countryCode,
        countryCode: city.countryCode,
        lat: city.lat,
        lon: city.lon,
        timeZone: city.timeZone,
        utcOffsetMinutes: offset,
        arrivalOffsetSeconds: times[i] as number,
        gifts: Math.round(city.population * 0.2),
      });
    });
    previous = ordered.at(-1) ?? previous;
    previousLeaves = groupMidnight + (times.at(-1) ?? start) + DWELL_SECONDS;
  });

  // Self-check: no leg may exceed MAX_LEG_SPEED_KMS (the engine's continuity guarantee).
  let from: GeoPoint = NORTH_POLE;
  let leaves = -DEPARTURE_OFFSET_MINUTES * 60;
  for (const stop of stops) {
    const arrives = -stop.utcOffsetMinutes * 60 + stop.arrivalOffsetSeconds;
    const speed = greatCircleDistanceKm(from, stop) / (arrives - leaves);
    if (speed > MAX_LEG_SPEED_KMS) {
      throw new Error(`Leg into ${stop.name} needs ${speed.toFixed(1)} km/s`);
    }
    from = stop;
    leaves = arrives + DWELL_SECONDS;
  }
  const homeSpeed = greatCircleDistanceKm(from, NORTH_POLE) / RETURN_FLIGHT_SECONDS;
  if (homeSpeed > MAX_LEG_SPEED_KMS) {
    throw new Error(`Flight home needs ${homeSpeed.toFixed(1)} km/s`);
  }

  const route = parseRoute({
    schemaVersion: 1,
    routeVersion: `${String(year)}.1`,
    home: NORTH_POLE,
    departureLocalMidnightOffsetMinutes: DEPARTURE_OFFSET_MINUTES,
    dwellSeconds: DWELL_SECONDS,
    returnFlightSeconds: RETURN_FLIGHT_SECONDS,
    stops,
    attribution:
      'Contains data from GeoNames (https://www.geonames.org), licensed under CC BY 4.0. Gift counts are illustrative.',
  });

  const sourceCapitalIds = capitals
    .map((c) => idOf.get(c.geonameId))
    .filter((id) => id !== undefined);
  writeFileSync(`${DATA}/route.json`, `${JSON.stringify(route, null, 2)}\n`);
  writeFileSync(
    `${DATA}/route-meta.json`,
    `${JSON.stringify({ year, sourceCapitalIds }, null, 2)}\n`,
  );
  console.log(
    `Wrote ${String(route.stops.length)} stops across ${String(offsets.length)} offsets (${String(sourceCapitalIds.length)} capitals).`,
  );
}

await main();
