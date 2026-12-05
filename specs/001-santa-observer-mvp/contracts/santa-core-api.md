# Library Contract: `@santa/core`

Framework-agnostic domain package consumed by both the 2D and 3D views (Principle II) and by
the route generator. Pure functions only; no DOM, no network, no `Date.now()` calls outside
`createTrustedClock`. Types are described in [data-model.md](../data-model.md).

## Route

```ts
parseRoute(input: unknown): Route                 // throws RouteValidationError (with path + reason)
seasonYear(nowUtc: number): number
departureUtc(route: Route, year: number): number
returnUtc(route: Route, year: number): number
arrivalUtc(route: Route, year: number, stopIndex: number): number
```

## Journey

```ts
getJourneyState(route: Route, year: number, nowUtc: number): JourneyState
travelledPath(route: Route, year: number, nowUtc: number, options?: { stepKm?: number }): LngLat[]   // unwrapped longitudes; stepKm default 100 (DEFAULT_PATH_STEP_KM)
remainingStopIndices(state: JourneyState, route: Route): number[]
```

**Guarantees** (each covered by tests):

- Deterministic: same inputs give deep-equal output.
- Continuity: for any `t`, `distance(position(t), position(t + 1s)) < 50 km`, including
  antimeridian and polar legs.
- `giftsDelivered` and `stopsVisited` never decrease as `nowUtc` increases.
- Boundaries: exact departure, exact arrival, exact end of dwell and exact return follow the
  `>=` rule in data-model.md.

## Geo

```ts
greatCircleDistanceKm(a: GeoPoint, b: GeoPoint): number
interpolateGreatCircle(a: GeoPoint, b: GeoPoint, fraction: number): GeoPoint
initialBearingDeg(a: GeoPoint, b: GeoPoint): number
densifyLeg(a: GeoPoint, b: GeoPoint, stepKm?: number): LngLat[]
unwrapLongitudes(path: LngLat[]): LngLat[]
```

## Clocks

```ts
interface Clock { now(): number }
createFixedClock(t: number): Clock
createTrustedClock(opts: { fetchServerTime: () => Promise<number>; deviceNow?: () => number;
  monotonicNow?: () => number }): Clock & { sync(): Promise<void>; isTrusted: boolean }
createPreviewClock(opts: { startUtc: number; endUtc: number; realNow?: () => number }):
  Clock & { play(): void; pause(): void; restart(): void; setSpeed(s: 1 | 60 | 600): void;
  status: 'playing' | 'paused' | 'ended' }
```

## My Location

```ts
searchStops(route: Route, query: string, limit?: number): number[]   // stop indices
nearestStop(route: Route, point: GeoPoint): number
areaStatus(route: Route, year: number, nowUtc: number, stopIndex: number): AreaStatus
```

## Preferences

```ts
parsePreferences(raw: string | null, route: Route): ViewPreferences   // never throws
serializePreferences(p: ViewPreferences): string
```
