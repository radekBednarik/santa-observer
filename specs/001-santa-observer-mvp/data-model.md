# Data Model: Santa Claus Observer MVP

All domain types live in `packages/santa-core` and are framework-agnostic (Constitution
Principle II). Times are UTC epoch milliseconds unless stated otherwise (Principle I).

## Route (static, versioned data)

Year-independent description of Santa's journey. Stored as `route.json` (schema:
[contracts/route.schema.json](contracts/route.schema.json)), generated at build time by
`packages/route-data` and validated on load.

| Field | Type | Rules |
|-------|------|-------|
| `schemaVersion` | integer | MUST equal `1` for this release |
| `routeVersion` | string | e.g. `2026.1`; shown in the About dialog |
| `home` | `GeoPoint` | North Pole, `{ lat: 90, lon: 0 }` |
| `departureLocalMidnightOffsetMinutes` | integer | UTC offset of the first time zone to reach midnight; `840` (UTC+14) gives departure 24 Dec 10:00 UTC |
| `dwellSeconds` | integer | Time Santa spends at each stop, `1..120` |
| `returnFlightSeconds` | integer | Duration of the last leg back home, `600..7200` |
| `stops` | `Stop[]` | 200..400 entries, ordered by visit order |
| `attribution` | string | Data source credit (GeoNames, CC BY 4.0) |

### Stop

| Field | Type | Rules |
|-------|------|-------|
| `id` | string | Unique, stable slug (e.g. `cz-prague`) |
| `name` | string | City name, non-empty |
| `country` | string | Country name, non-empty |
| `countryCode` | string | ISO 3166-1 alpha-2 |
| `lat` | number | `-90..90` |
| `lon` | number | `-180..180` |
| `timeZone` | string | IANA zone (informational, used by the route generator) |
| `utcOffsetMinutes` | integer | Offset in force on 24/25 Dec, `-720..840` |
| `arrivalOffsetSeconds` | integer | Seconds after local midnight Santa arrives, `0..3540` (FR-003) |
| `gifts` | integer | `>= 0`, illustrative estimate from population |

**Validation rules** (enforced by the core schema, tested):

- Stop `id`s are unique.
- Absolute arrival times (see below) are strictly increasing in array order, so the order of
  visits is consistent with time.
- The first arrival is at least `MIN_FIRST_FLIGHT_SECONDS = 600` after departure. The gap
  between consecutive arrivals is at least `dwellSeconds` plus 1 second.
- Generated route constants: `dwellSeconds = 20`, `returnFlightSeconds = 3600`. With a
  57-minute window this allows up to about 160 stops per offset group, far above real need.
- An invalid route fails fast with a descriptive error; the UI shows a friendly error screen
  rather than a broken map.

### Derived times (pure functions, per season year `Y`)

```text
localMidnightUtc(stop, Y) = Date.UTC(Y, 11, 25, 0, 0, 0) - stop.utcOffsetMinutes * 60_000
arrivalUtc(stop, Y)       = localMidnightUtc(stop, Y) + stop.arrivalOffsetSeconds * 1000
departFromStopUtc         = arrivalUtc + dwellSeconds * 1000
departureUtc(Y)           = Date.UTC(Y, 11, 25) - departureLocalMidnightOffsetMinutes * 60_000
returnUtc(Y)              = departFromStopUtc(lastStop) + returnFlightSeconds * 1000
```

**Season year**: `Y = UTC year of now`. This yields: countdown from 1 Jan to departure,
live journey on 24/25 Dec, "returned" summary from `returnUtc(Y)` until 31 Dec.

## Journey State (derived, never stored)

`getJourneyState(route, Y, nowUtc): JourneyState` is a pure function of its inputs.

| Field | Type | Notes |
|-------|------|-------|
| `phase` | `'pre-departure' \| 'in-flight' \| 'at-stop' \| 'returned'` | See transitions |
| `position` | `GeoPoint` | Interpolated along the great circle of the current leg |
| `headingDeg` | number | Initial bearing toward the next point, `0..360` |
| `lastStopIndex` | integer | `-1` before the first stop |
| `nextStopIndex` | integer \| null | `null` when heading home or returned |
| `nextArrivalUtc` | number \| null | Arrival time at next stop, or at home on the last leg |
| `stopsVisited` | integer | Count of stops with `arrivalUtc <= now` |
| `giftsDelivered` | integer | Sum of `gifts` of visited stops (step at arrival) |
| `departureUtc`, `returnUtc` | number | For countdowns and summaries |

### Phase transitions

```text
pre-departure --(now >= departureUtc)--> in-flight (leg: home -> stop[0])
in-flight     --(now >= arrivalUtc(next))--> at-stop
at-stop       --(now >= arrival + dwell)--> in-flight (leg: stop[i] -> stop[i+1] or home)
in-flight     --(now >= returnUtc, leg to home)--> returned
```

Boundary rule: each transition happens at `>=`, so exactly at an arrival instant Santa is
`at-stop` and the stop counts as visited. Exactly at `departureUtc` Santa is `in-flight` at
home.

### Path geometry

- `travelledPath(route, Y, now)`: line from home through visited stops to the current
  position. `remainingStops`: stops not yet visited.
- Longitudes are **unwrapped** (continuous, may go beyond ±180) so lines cross the
  antimeridian the short way instead of across the whole map.
- Each leg is densified along the great circle (one point per ~100 km) for drawing.
- In the 2D view, latitudes beyond ±82° are clamped for display only, for Santa's marker and the
  travelled path alike: Web Mercator ends at ±85.05°, and a symbol at that edge is cut off, so the
  sleigh is shown just inside the map and the path starts under it. The globe shows true
  latitudes.

## Clock (injectable time source)

```text
interface Clock { now(): number }   // UTC epoch ms
```

| Implementation | Behaviour |
|----------------|-----------|
| `TrustedClock` | Anchored on the monotonic clock: `now = anchorUtc + (monotonicNow - anchorMono)`, where the anchor is `server + rtt/2` from the best of 3 samples by lowest round-trip against `GET /api/time` (each sample times out after 5 s; answers outside 2020 to 2100 are ignored). Device clock errors and jumps therefore never move Santa. Before the first successful sync it uses the device clock with `isTrusted = false`. A later failed sync keeps the last anchor and stays trusted. The web layer resyncs every 10 min and on `visibilitychange`, `pageshow`, `focus` and `online`, because monotonic time may stall during device sleep. |
| `FixedClock` | Always returns a given instant (tests). |
| `PreviewClock` | `journeyTime = anchorJourneyTime + (realNow - anchorRealTime) * speed` while playing; frozen while paused. |

## Preview Session (in memory only)

| Field | Type | Rules |
|-------|------|-------|
| `speed` | `1 \| 60 \| 600` | Default `60` |
| `status` | `'playing' \| 'paused' \| 'ended'` | |
| `journeyTimeUtc` | number | Starts at `departureUtc(Y)`, clamped to `[departureUtc, returnUtc]` |

Rules: only startable when the live phase is `pre-departure` or `returned` (FR-025).
Changing speed re-anchors at the current journey time, so there is no jump. If live
departure arrives while previewing, the session ends and live mode takes over.

## View Preferences (device-local, `localStorage`)

Key `santa-observer:prefs:v1`:

| Field | Type | Rules |
|-------|------|-------|
| `view` | `'2d' \| '3d'` | Default `'2d'`; forced to `'2d'` when 3D is unsupported |
| `follow` | boolean | Default `true` |
| `areaStopId` | string \| undefined | Must reference an existing stop id, otherwise ignored. Never raw coordinates (FR-030) |

Corrupt or unknown stored values are discarded and replaced with defaults.

## My Location (derived)

- `searchStops(route, query)`: case- and diacritic-insensitive match on city and country
  name, prefix matches first, max 10 results.
- `nearestStop(route, point)`: stop with the smallest great-circle distance. The input point
  is used once and discarded; it is never stored or sent anywhere.
- `areaStatus(route, Y, now, stopIndex)`: `{ status: 'upcoming', arrivalUtc, distanceKm }` or
  `{ status: 'visited', arrivalUtc }`.
