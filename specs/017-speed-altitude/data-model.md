# Data Model: Speed and Altitude Readouts

No stored data changes; `route.json` is untouched. All values are derived per instant.

## FlightReadout (new, `packages/santa-core/src/journey/flight.ts`)

| Field | Type | Rules |
|-------|------|-------|
| `speedKmh` | number | ≥ 0, unrounded. 0 when parked or outside the journey. At cruise equals the leg's even map speed. |
| `altitudeM` | number | 0..10,000, unrounded. 0 when parked or outside the journey. |

Frozen constant `GROUNDED: FlightReadout = { speedKmh: 0, altitudeM: 0 }`.

## JourneyState (changed, `journey/state.ts`)

- New field `flight: FlightReadout`, present in every phase (`pre-departure`, `in-flight`,
  `at-stop`, `returned`).

## Flight part (derived inside `flightReadout`, not exported)

| Attribute | Source |
|-----------|--------|
| start/end (ms after take-off) | `[0, legMs]`, or split around a pit stop's parked window |
| cruise speed | `leg.totalKm / flownHours`, flown time excludes the pit stop's parked time |
| cruise altitude | `clamp(10 · leg.totalKm, 300, 10,000)` |
| ramp | `min(120 s, partLength / 3)` |

## Constants (exported for tests)

| Name | Value |
|------|-------|
| `MAX_RAMP_SECONDS` | 120 |
| `ALTITUDE_M_PER_KM` | 10 |
| `MIN_CRUISE_ALTITUDE_M` | 300 |
| `MAX_CRUISE_ALTITUDE_M` | 10,000 |
| `AIR_DROP_SPEED_FACTOR` | 0.6 |
| `AIR_DROP_ALTITUDE_FACTOR` | 0.7 |

## State transitions

```text
parked (0, 0) --take-off--> climb/accelerate --> cruise --[air drop: dip, hold, recover]--> cruise
   ^                                                                                       |
   +---------------------------- landing (stop or pit stop) <-- descend/decelerate <-------+
```
