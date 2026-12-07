# Data Model: Ježíšek Mode

## Bringer (core)

`type Bringer = 'santa' | 'jezisek'`

| Field | Santa | Ježíšek |
| --- | --- | --- |
| home | route.home (North Pole) | BETHLEHEM `{ lat: 31.7054, lon: 35.2024 }` |
| scheduleShiftMinutes | 0 (absent) | 360 |
| landSpans | route.landSpans | first and last leg `[]`, others unchanged |

`bringerRoute(route, bringer): Route`: identity for `'santa'`. For `'jezisek'` it returns a frozen
derived route, memoised per base route. Invariants:

- `arrivalUtc(j, y, i) === arrivalUtc(route, y, i) - 6 h` for every stop `i`; the same holds for
  `departureUtc`, `departFromStopUtc` and `returnUtc`.
- `j.stops === route.stops` (same ids, order and gifts); `j.worldPopulation === route.worldPopulation`.
- `getJourneyState(j, y, t)` between the first arrival and the last take-off has the same
  `lastStopIndex`, `nextStopIndex` and position as `getJourneyState(route, y, t + 6 h)`.
- `giftsDelivered` never decreases and equals `worldPopulation.count` once returned.

## Route (core) – change

`scheduleShiftMinutes?: number`: optional integer 0..720. Absent in `route.json`; set only by
`bringerRoute`. `times.ts` base instant = `Date.UTC(year, 11, 25) - shift × 60 000`.

## ViewPreferences (core) – change

| Field | Type | First-visit default | Missing/invalid fallback |
| --- | --- | --- | --- |
| bringer | `'santa' \| 'jezisek'` | `'santa'` | `'santa'` |

## App state (web store) – change

- `baseRoute: Route | null`: the loaded route (Santa's).
- `bringer: Bringer`: persisted.
- `route: Route | null`: `bringerRoute(baseRoute, bringer)` (the active route; every consumer reads
  this).
- `setBringer(b)`: no-op if unchanged. Otherwise it sets `bringer` and `route`, persists, and in
  preview mode replaces `previewClock` with one over the new route's departure→return, at
  `newDeparture + (oldNow - oldDeparture)` clamped to the new range, keeping speed and the paused
  state.

## Bringer texts (web)

`{ name, possessive, home, soundName }`, see research R8.

## Little-bell schedule (web, pure)

State: `{ nextFlyingRing: number | null, lastArrivalRing: number | null }`. Input per tick:
`now` (audio seconds), `mode: 'flying' | 'parked' | 'silent'`, `arrived: boolean`, `rng`.
Output: strikes `{ at: number, level: number }[]` to schedule within the look-ahead.

Rules:

- flying: one strike at level 0.5 when `now ≥ nextFlyingRing`, then
  `nextFlyingRing = now + 4 + 3·rng()`;
- arrived and (`lastArrivalRing` null or `now - lastArrivalRing ≥ 8`): strikes at
  `now, now + 0.4, now + 0.8` (level 1), and the next flying ring is pushed after the arrival ring;
- silent: no strikes, and the state resets so the next flight starts a fresh ring;
- the next ring is never scheduled in the past (no bursts).

## Figure parts (web)

Ježíšek group parts: `child`, `robe`, `halo`, `cloud`, `angel-left`, `angel-right`, `glow`.
Santa parts are unchanged (`SLEIGH_PARTS`).
