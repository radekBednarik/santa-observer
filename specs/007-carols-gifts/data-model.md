# Data Model: Carols, a World-Sized Gift Count and Falling Gifts

## Route (schema version 2)

Changes to `packages/route-data/data/route.json` and `RouteSchema` (`@santa/core`):

| Field             | Type                       | Rule                                                                                         |
| ----------------- | -------------------------- | -------------------------------------------------------------------------------------------- |
| `schemaVersion`   | literal `2`                | was 1                                                                                        |
| `routeVersion`    | `"2026.2"`                 | bumped                                                                                       |
| `worldPopulation` | `{ count: int, source: string }` | `count ≥ 1`, `source` non-empty                                                        |
| `landSpans`       | `[number, number][][]`     | length = `stops.length + 1`; entry `k` is leg `k` (into stop `k`; the last entry is the flight home). Each pair is `0 ≤ start < end ≤ 1`, sorted, not overlapping |
| `stops[].gifts`   | int ≥ 0                    | rescaled: `Σ gifts = round(count × 0.5)` (largest remainder)                                 |
| `attribution`     | string                     | adds Natural Earth (public domain) and the population source                                 |

Cross-field rules (`parse.ts`): `landSpans.length === stops.length + 1`; `Σ gifts ≤ count`; if
`count − Σ gifts > 0` there must be at least one span.

## Timeline (cached per route and year, `journey/state.ts`)

Adds `landSecondsPrefix: number[]` (length `stops.length + 2`), `totalLandSeconds`,
`flightGifts = count − Σ gifts`, and leg flight start and end times (already derivable).

## JourneyState

| Field            | Change                                                                       |
| ---------------- | ---------------------------------------------------------------------------- |
| `giftsDelivered` | now stop gifts of visited stops + in-flight gifts so far (R4)                |
| `overLand`       | NEW `boolean`: in flight and inside a land span of the current leg            |

Invariants: `giftsDelivered` is an integer, 0 before departure, `count` after return, and never
decreases over time.

## ViewPreferences

| Field   | Type      | Default |
| ------- | --------- | ------- |
| `sound` | `boolean` | `true`  |

## Web-only state (not in the simulation)

- **CameraView** `{ center: {lng, lat}, zoom, pitch, bearing }`: published by `MapView` each frame
  to a small shared probe. `null` when no map is shown (status view).
- **Audio state** `{ supported, unlocked, enabled, visible, playing, gain, track }`: exposed as
  `window.__SANTA_AUDIO__`.
- **Falling gift** `{ seed, releasedAtMs, origin: Vec3, velocity: Vec3, spinAxis: Vec3,
  spinRate, size, colour, ribbon, lifetimeS }`: pooled, display only. Its pose at age `τ` is a
  pure function (research R9).
