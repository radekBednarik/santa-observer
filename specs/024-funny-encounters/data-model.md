# Data Model: Funny Encounters

## Encounter (route.json, `encounters[]`)

| Field           | Type                                                                             | Rules                                                                       |
| --------------- | -------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| id              | string                                                                           | `^en-[0-9]{2}-[a-z]+$`, unique                                              |
| kind            | `'jets' \| 'ufo' \| 'parallel' \| 'stork' \| 'station' \| 'geese' \| 'balloons'` |                                                                             |
| leg             | integer ≥ 1                                                                      | < number of legs; flight leg into stop `leg`                                |
| at              | number in (0, 1)                                                                 | start as a time fraction of the leg's flight; window ends inside the flight |
| durationSeconds | 120                                                                              | equals the phase total                                                      |
| caption         | integer ≥ 0                                                                      | index of the caption variant for the kind                                   |
| place           | non-empty string                                                                 | "flying over" text at the midpoint                                          |

Cross-field rules (parse.ts): entries in time order; legs exist; no overlap with any refreshment
window; each kind present at least once when the array is non-empty.

## Encounter phases

`arrive` (30 s) → `act` (60 s) → `leave` (30 s).

## EncounterTime (derived, core)

`{ index, kind, startUtc, endUtc, actStartUtc, actEndUtc }` per season year, memoised per route.

## EncounterState (derived, in JourneyState as `encounter`)

| Field                    | Meaning                                                           |
| ------------------------ | ----------------------------------------------------------------- |
| current                  | `{ index, kind, phase, phaseProgress, startUtc, endUtc } \| null` |
| nextIndex / nextStartUtc | first encounter not started yet, or null                          |
| count                    | encounters started so far (incl. the current one)                 |

## EncounterPose (web, pure)

Per kind: list of figure offsets in team space, a bank, `visible`, and kind extras (`beam`,
`portal` 0..1, `caught`).
