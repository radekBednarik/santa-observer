# Data Model: Natural Turns Between Stops

No persisted data changes. Route data and its schema are unchanged.

## LegGeometry (new, `@santa/core`, derived per route)

One per leg: `legs[i]` goes from home (i = 0) or stop i-1 to stop i; `legs[stops.length]` is the
flight home.

| Field                 | Type                                           | Meaning                                                                                                                                                                   |
| --------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `from`                | `GeoPoint`                                     | Leg start (home or previous stop)                                                                                                                                         |
| `to`                  | `GeoPoint`                                     | Leg end (stop or home)                                                                                                                                                    |
| `arc`                 | `DepartureArc \| null`                         | Null for the first leg, turns < 0.5° (they get a sub-second pivot), legs < 1 m, and hops too quick for a 30°/s arc                                                        |
| `straightFrom`        | `GeoPoint`                                     | Start of the great-circle part (arc exit, or `from`)                                                                                                                      |
| `arcKm`               | `number`                                       | Arc length, 0 without arc                                                                                                                                                 |
| `straightKm`          | `number`                                       | Great-circle distance `straightFrom → to`                                                                                                                                 |
| `totalKm`             | `number`                                       | `arcKm + straightKm`                                                                                                                                                      |
| `departureHeadingDeg` | `number`                                       | Heading at take-off (arrival heading of the previous leg, or bearing to `to` without arc)                                                                                 |
| `arrivalHeadingDeg`   | `number`                                       | Final course at `to`; carried over from the previous leg for zero-length legs                                                                                             |
| `pivot`               | `{ fromDeg, toDeg, turnDeg, seconds } \| null` | Pivot at the end of the preceding stop (research R2a); `turnDeg` is signed (positive = right, the side an arc would use); null when the leg has an arc or exactly no turn |

### DepartureArc

| Field             | Type       | Meaning                                                |
| ----------------- | ---------- | ------------------------------------------------------ |
| `center`          | `GeoPoint` | Centre of the turning circle                           |
| `radiusKm`        | `number`   | `min(0.05 × legKm, 150, max(40, speedKmPerS / 27°/s))` |
| `startBearingDeg` | `number`   | Bearing from `center` to `from`                        |
| `turnSign`        | `1 \| -1`  | +1 right (clockwise), −1 left; +1 for an exact U-turn  |
| `turnRad`         | `number`   | Exit turn angle θ*, in (0, 2π)                         |

**Validation / invariants**

- `arc.radiusKm ≤ 0.05 × greatCircle(from, to)`; `≤ 40` unless the leg is fast enough to need more; never above 150 km (`ARC_HARD_MAX_RADIUS_KM`), legs needing more pivot.
- `arcKm / totalKm ≤ 0.25`.
- `arc` and `pivot` are never both set; arc turn rate over the leg's flight ≤ 30°/s; pivot
  `seconds = 1.5 × |toDeg − fromDeg| / 30` (short way), ≤ dwell.
- Heading at `s = arcKm` from the arc equals the great-circle bearing `straightFrom → to` within
  1e-6°.
- Sampling at `s = totalKm` returns `to` exactly.

**Operations**: `sampleLeg(leg, s) → { position, headingDeg, bankDeg }`,
`densifyLegGeometry(leg, upToKm, stepKm) → LngLat[]`, `legGeometries(route) → readonly LegGeometry[]`.

## JourneyState (changed)

| Field        | Change                                                                                                                                                                                                                                        |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `position`   | In flight follows the leg geometry (arc, then great circle). At a pole, longitude = the adjacent leg's other end.                                                                                                                             |
| `headingDeg` | In flight: path tangent. At a stop: arrival heading of the incoming leg (was: bearing to the next stop), easing to the next bearing during a short-hop pivot. Returned: arrival heading of the flight home (was: 0). Pre-departure unchanged. |
| `bankDeg`    | **New.** Signed lean in degrees, positive = right,                                                                                                                                                                                            | value | ≤ 15; non-zero only on a departure arc. |

Phases, stop indices, arrival times, gifts: unchanged.

## Display state (web, not part of the simulation)

`TurnPresenter` holds `{ headingDeg, bankDeg, lastFrameMs }` of the last frame drawn; it outputs
a `JourneyState` copy with eased `headingDeg`/`bankDeg`.
