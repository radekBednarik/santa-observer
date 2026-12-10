# Contract: Refreshments (016)

## @santa/core public API additions

```ts
export type RefreshmentKind = 'pit-stop' | 'air-drop';
export type RefreshmentPhase =
  | 'landing' | 'drinking' | 'take-off'                 // pit stop
  | 'fly-in' | 'lower' | 'raise' | 'fly-away';          // air drop (+ 'drinking')
export const PIT_STOP_PHASES: readonly { phase: RefreshmentPhase; seconds: number }[];
export const AIR_DROP_PHASES: readonly { phase: RefreshmentPhase; seconds: number }[];
export type Refreshment;            // schema output type (data-model.md)
export interface RefreshmentTime { index; kind; startUtc; endUtc; drinkStartUtc; drinkEndUtc }
export interface RefreshmentState { current; nextIndex; nextStartUtc; mugs }
export function refreshmentTimes(route: Route, year: number): readonly RefreshmentTime[];
export function standPoints(route: Route): readonly { index; lng; lat; headingDeg }[];
// JourneyState gains: refreshment: RefreshmentState
```

## Debug / e2e surface (window)

- `__SANTA_STATE__.refreshment` – the RefreshmentState of the last frame (via JourneyState).
- `__SANTA_REFRESHMENT__` – 3D frame info: `{ helper: 'plane' | 'angels' | null, helperShown: boolean,
  stands: number /* drawn */, mugShown: boolean, lift: number }`; 2D: `helper` from the 2D layer,
  `stands` = features in the stands source.
- `__SANTA_AUDIO__` gains `drone: boolean` and `sips: number`.

## UI

- Info panel (`data-testid`): `info-refreshment` (headline while refreshing, e.g.
  "Refreshing at Jingle's Eggnog Shack, Egypt" / "Eggnog air drop"), `info-next-refreshment`
  ("Pit stop at <name>, <country>" or "Air drop", hidden when none left), `info-next-refreshment-countdown`,
  `info-mugs` ("<n>" with label "Mugs of eggnog" / "Mugs of hot cocoa").
- Summary: `summary-mugs`.
- 2D layers: `refreshment-stands` (symbol, property `used`), `refreshment-helper` (symbol),
  `refreshment-rope` (dashed line), `drinking-badge` (symbol on the gift-bringer).
- Stand details card: `stand-details` with name, country, kind, time ("Planned at HH:MM" /
  "Visited at HH:MM" in the viewer's local time like stop details).
