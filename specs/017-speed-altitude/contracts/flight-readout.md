# Contract: Flight Readout

## santa-core API

```ts
export interface FlightReadout { readonly speedKmh: number; readonly altitudeM: number }
export const GROUNDED: FlightReadout;

/** Inputs taken from getJourneyState's in-flight branch (all ms are relative to the leg's take-off). */
export function flightReadout(input: {
  legKm: number;          // leg.totalKm
  legMs: number;          // take-off to arrival, including a pit stop's parked time
  elapsedMs: number;      // time since take-off, 0..legMs
  pit?: { startMs: number; durationMs: number };     // parked window, if the leg has a pit stop
  airDrop?: { startMs: number; durationMs: number }; // the leg's air drop, if any
}): FlightReadout;

export function airDropOnLeg(route: Route, leg: number): Refreshment | undefined;

interface JourneyState { /* ...existing... */ flight: FlightReadout }
```

Guarantees:

- Pure; same input, same output. Never negative, never NaN for `legMs > 0`.
- `elapsedMs` inside the parked window → `GROUNDED`.
- At part boundaries (take-off, landing) both values are 0.
- `speedKmh ≤ legKm / ((legMs - pitDuration) / 3.6e6)` and `altitudeM ≤ clamp(10·legKm, 300, 10000)`.
- `getJourneyState(...).flight` is `GROUNDED` in `pre-departure`, `at-stop` and `returned`.

## UI contract (`InfoPanel`)

| Row label | Test id | Text |
|-----------|---------|------|
| Speed | `info-speed` | `formatSpeed(flight.speedKmh)`, e.g. `23,140 km/h`, `0 km/h` |
| Altitude | `info-altitude` | `formatAltitude(flight.altitudeM)`, e.g. `8,350 m`, `0 m` |

Rows sit after "Arrives in" and before "Stops visited". Shown whenever the panel is shown.

## Debug contract (e2e)

`window.__SANTA_STATE__.flight` mirrors `JourneyState.flight` for the last ticked instant.
