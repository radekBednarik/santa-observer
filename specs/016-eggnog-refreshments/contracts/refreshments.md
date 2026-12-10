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
export function legPathFraction(pit, elapsedMs, legMs): number;   // shared by state and path
export function pitStopOnLeg(route: Route, leg: number): Refreshment | undefined;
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
- 2D layers: `refreshment-stands` (symbol; picture `stand-<eggnog|cocoa>[-used]`),
  `refreshment-helper` (symbol; picture `helper-<plane|angels>[-rope]`: the dashed rope and basket are
  part of the `-rope` picture, anchored at the gift-bringer so the rope ends at his marker) and
  `drinking-badge` (symbol), both fed by the `refreshment-overlay` source.
- Map container data attributes: `data-stands` (stands in the 2D source), `data-refreshment-overlay`
  (comma-separated pictures of the helper and badge shown).
- Stand details card: `stand-details` with name, country, kind, time ("Planned at HH:MM" /
  "Visited at HH:MM" in the viewer's local time like stop details).
