# Data Model: Eggnog Refreshments (016)

## Refreshment (route data, `route.refreshments[]`)

| Field | Type | Rules |
|-------|------|-------|
| `id` | string | `^rf-[a-z0-9-]+$`, unique |
| `kind` | `'pit-stop' \| 'air-drop'` | |
| `leg` | integer | `1 ≤ leg ≤ stops.length - 1` (leg `k` flies from stop `k-1` into stop `k`); at most one refreshment per leg |
| `at` | number | path fraction `0 < at < 1` where it starts (pit stop: the stand's place) |
| `durationSeconds` | integer | 180 for pit stops, 120 for air drops |
| `names` | `{ santa: string, jezisek: string }` | pit stops only; non-empty; each unique across stands |
| `country` | string | pit stops only; non-empty |
| `countryCode` | string | pit stops only; ISO 3166-1 alpha-2 |

Cross-field rules (`parse.ts`, rejected with `RouteValidationError`):

- refreshments are in strictly increasing `leg` order (so they are in time order and never overlap);
- pit stop: leg flight time `F` (arrival minus previous departure) satisfies `F - 180 ≥ F / 2`;
  `at` lies inside one of the leg's land spans;
- air drop: `at·F + 120 ≤ F` and `[at, at + 120/F]` overlaps no land span;
- air drops carry no `names`/`country`; pit stops must carry all three.

The field is optional; absent means no refreshments. `routeVersion` becomes `2026.3`.

## Derived refreshment times (per route, season year; memoised)

`refreshmentTimes(route, year): RefreshmentTime[]`, one per refreshment:
`{ index, kind, startUtc, endUtc, drinkStartUtc, drinkEndUtc }`.

- leg start `S = departFromStopUtc(leg-1)`, leg flight `F = arrivalUtc(leg) - S`;
- pit stop: `startUtc = S + at·(F - D)`; air drop: `startUtc = S + at·F`; `endUtc = startUtc + D`.
- Ježíšek: the same through `bringerRoute` (times shift with `scheduleShiftMinutes`).

## RefreshmentState (`JourneyState.refreshment`)

| Field | Type | Meaning |
|-------|------|---------|
| `current` | `CurrentRefreshment \| null` | the refreshment in progress |
| `nextIndex` | `number \| null` | first refreshment with `startUtc > now` |
| `nextStartUtc` | `number \| null` | its start |
| `mugs` | integer | refreshments with `drinkEndUtc ≤ now` |

`CurrentRefreshment = { index, kind, phase, phaseProgress (0..1), startUtc, endUtc }`.

Phases and lengths (seconds):

- pit stop: `landing` 20 → `drinking` 140 → `take-off` 20;
- air drop: `fly-in` 25 → `lower` 15 → `drinking` 40 → `raise` 15 → `fly-away` 25.

State transitions follow time only (pure function of route, year, instant). Before departure:
`current = null`, `mugs = 0`, next = first. After return: `current = null`, `next = null`,
`mugs = refreshments.length`.

## Stand (view model)

Derived from pit stops: `{ index, name (by bringer), country, lng, lat, headingDeg, used }` where the
position and heading are `sampleLeg(legs[leg], at·totalKm)` and `used = now ≥ endUtc`.

## Helper pose (view model, 3D)

`helperPose(phase, progress) → { offset: [x, y, z] (team lengths, team model space), basketDrop
(0..1 rope length), visible }`; `pitStopLift(phase, progress) → 0..1` (1 = flight height).
