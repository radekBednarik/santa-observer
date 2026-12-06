# Contract: `@santa/core` and debug hooks

## `getJourneyState(route, year, nowUtc): JourneyState`

Unchanged signature. Changes:

- New field `bankDeg: number` (positive = leaning right, `|bankDeg| ≤ MAX_BANK_DEG`).
- `position` and `headingDeg` follow the departure-arc leg geometry (data-model.md).
- Continuity guarantee: for any two instants 1 s apart, `|Δ headingDeg|` (short way) ≤ 30°.
- Position at a pole carries the adjacent leg's longitude.

## New exports

```ts
export const MAX_BANK_DEG: number; // 15
export const ARC_FRACTION: number; // 0.05
export const ARC_MAX_RADIUS_KM: number; // 40, usual radius cap
export const ARC_HARD_MAX_RADIUS_KM: number; // 150, absolute cap for very fast legs
export const MAX_TURN_DEG_PER_S: number; // 30, arc turn rate limit and pivot peak rate
export interface DepartureArc {
  /* data-model.md */
}
export interface Pivot {
  fromDeg: number;
  toDeg: number;
  turnDeg: number;
  seconds: number;
}
export interface LegGeometry {
  /* data-model.md */
}
export interface LegSample {
  position: GeoPoint;
  headingDeg: number;
  bankDeg: number;
}
export function legGeometries(route: Route): readonly LegGeometry[];
export function sampleLeg(leg: LegGeometry, km: number): LegSample;
/** Heading at pivot progress 0..1 (smoothstep). */
export function pivotHeadingDeg(pivot: Pivot, progress: number): number;
/** Path points along a leg up to `upToKm` (arcs included). */
export function densifyLegGeometry(leg: LegGeometry, upToKm: number, stepKm: number): LngLat[];
```

## `travelledPath(route, year, nowUtc, { stepKm })`

Unchanged signature; completed legs and the current partial leg include arc points. Last point
equals `getJourneyState(...).position` (after longitude unwrapping).

## Debug hooks (e2e)

- `window.__SANTA_STATE__.bankDeg`: pure bank (via the spread of `JourneyState`).
- `window.__SANTA_HEADING__`: displayed (eased) heading.
- `window.__SANTA_MODEL__.bankDeg`: bank the 3D model was drawn with.
