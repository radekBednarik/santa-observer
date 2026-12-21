# Contract: Encounters (024)

## @santa/core public API additions

```ts
export const ENCOUNTER_KINDS: readonly EncounterKind[]; // jets ufo parallel stork station geese balloons
export type EncounterKind; export type EncounterPhase = 'arrive' | 'act' | 'leave';
export const ENCOUNTER_PHASES: readonly { phase: EncounterPhase; seconds: number }[];
export const ENCOUNTER_SECONDS = 120;
export type Encounter;                    // schema output type
export function encounterTimes(route: Route, year: number): readonly EncounterTime[];
export function encounterPoint(route: Route, index: number): { lng; lat; headingDeg } | null;
export function encounterState(route: Route, year: number, nowUtc: number): EncounterState;
// JourneyState gains: encounter: EncounterState
```

## Debug / e2e surface (window)

- `__SANTA_STATE__.encounter` – EncounterState of the last frame.
- `__SANTA_ENCOUNTER__` – 3D frame info `{ kind: EncounterKind | null, shown: boolean }`; 2D:
  `{ kind, shown }` from the overlay.
- `__SANTA_AUDIO__` gains `encounterSounds: number` (cues played).
- Map container `data-encounter-overlay` = picture shown (`encounter-<kind>`) or empty.

## UI (`data-testid`)

- `info-encounter` on the headline while an encounter happens (caption text).
- `info-encounters` button: count; `info-next-encounter-countdown` span when one is coming.
- `encounters-dialog`, items `encounter-log-item` (newest first).
- Summary: `summary-encounters`.
