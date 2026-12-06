# Research: Natural Turns Between Stops

No open unknowns were left in Technical Context; the items below record the design choices.

## R1 - Shape of a turning leg

- **Decision**: Each leg after the first is a departure arc followed by a great-circle course
  (a "turn then straight" Dubins path on the sphere). The arc starts at the previous stop with the
  arrival heading, turns towards the side of the next stop (right for an exact U-turn) on a small
  circle of radius `r`, and ends at the first point where its tangent points at the next stop.
- **Rationale**: Matches the user's choice (lands straight, takes off forward, swings onto the
  new course). Heading is continuous by construction: the arc starts at the arrival heading and
  ends tangent to the great circle. Santa still lands exactly on each stop.
- **Alternatives**: rotating in place during the stop (rejected by the user); rounding the corner
  with a fillet that bypasses the stop (would break "parks on the stop"); arcs at both ends (more
  geometry, rejected by the user); Bezier/spline legs (no exact arrival tangent, harder on a
  sphere).

## R2 - Arc size and exit point

- **Decision**: `r = min(0.05 × legKm, max(40 km, v / (0.9 × 30°/s)))` (v = leg speed): normally capped at
  40 km, but very fast legs (several thousand km in a few minutes) get the radius that keeps the
  turn at 30°/s, found during implementation (8 such legs on the real route). Centre `C = destination(P, r, h_in ± 90°)`; point
  at turn angle θ is `destination(C, r, bearing(C, P) ± θ)`; its tangent is
  `bearing(X, C) ∓ 90°`. The exit θ* is found by scanning θ in 5° steps for the first sign change
  of `wrap(tangent(θ) − bearing(X(θ), N))`, then bisecting to 1e-6 rad. Turns under 0.5° and
  legs shorter than 1 m have no arc.
- **Rationale**: With `r ≤ legKm / 20` the next stop is always well outside the turning circle,
  so a tangent exit exists. Arc length ≤ `π r` ≤ 16% of the leg, so at constant speed the arc ends
  within the first quarter of the flight (SC-003). Median leg 481 km gives r ≈ 24 km, visible at
  follow zoom; 5 km hops get 250 m arcs. Using turf on the true sphere keeps tangency exact rather
  than approximate (SC-004 within 2°).
- **Turn speed**: at constant speed, turn time = `θ* r / v`, so it grows with the turn angle and
  is capped by the arc limits (spec FR-006).
- **Alternatives**: fixed radius (rejected by the user; awkward for 5 km hops); planar tangent
  formula (small error on the sphere, worse near poles).

### R2a - Short hops (found in /speckit-analyze)

- **Finding**: the real route has flights of 5, 6, 6, 10, 11 and 12 s. Arc turn rate is about
  `v / r = 1 / (ARC_FRACTION × T)` rad/s, so a 5 s flight would turn at ~225°/s.
- **Decision**: `MAX_TURN_DEG_PER_S = 30`. An arc turns at a constant rate `θ* / arcSeconds`; if
  that exceeds 30°/s the leg has no arc and gets a **pivot** instead: during the last
  `pivotSeconds = 1.5 × |Δ| / 30` seconds of the preceding stop (≤ 9 s of the 20 s dwell), the
  heading eases with smoothstep from the arrival heading to the bearing to the next stop, finishing
  at take-off. Smoothstep's peak rate is 1.5 × average, so the peak is exactly 30°/s. Bank stays 0
  (Santa is parked).
- **Rationale**: smooth, deterministic, keeps arrival times and the path exact; long hops keep the
  user's chosen departure arc.
- **Alternatives**: arcs on short hops (snap); slowing Santa (changes arrival times, FR-007).

## R3 - Where geometry lives and caching

- **Decision**: New `packages/santa-core/src/journey/leg.ts` builds `LegGeometry[]` for a route
  once (year-independent), sequentially, because each leg's arrival heading feeds the next leg's
  arc. Cached in a `WeakMap<Route, LegGeometry[]>` like `legCache` in `path.ts`.
- **Rationale**: Pure and deterministic; per-frame cost stays constant.

## R4 - Timing along a curved leg

- **Decision**: Flight window unchanged (`legStartTime` to `nextArrivalUtc`). Distance along the
  leg `s = fraction × (arcKm + straightKm)`; arc if `s ≤ arcKm`, else great-circle interpolation
  from the arc exit to the stop.
- **Rationale**: Keeps every arrival time and the end of the night identical (FR-007); speed
  rises by at most a few percent, invisible to visitors.

## R5 - Heading rules

- **Decision**: In flight, heading = path tangent (arc tangent, or bearing from position to stop
  on the straight). At a stop and after returning, heading = arrival heading of the incoming leg
  (final course at the stop). Pre-departure: bearing from home to the first stop (unchanged).
  For a zero-length incoming leg, the previous arrival heading carries over.
- **Arrival heading**: `(bearing(N, S) + 180) mod 360` where S is the straight part's start; at a
  pole target the final course is 0° (north pole) / 180° (south pole).

## R6 - Poles

- **Decision**: When Santa's position is exactly at a pole, its longitude is the longitude of the
  leg's other end (first leg: first stop; return: the arc exit / last point before the Pole).
- **Rationale**: At a pole, compass headings depend on the chosen meridian. Today the position
  snaps to `lon 0` at the Pole while the approach used the last stop's meridian, so the 3D model
  visibly spins at take-off and landing. Keeping the leg's meridian removes that snap (FR-009)
  and matches the path's `alignPolarEndpoints`.
- **Note**: existing tests asserting `position == route.home` at the Pole change to "latitude 90,
  longitude of the adjacent leg".

## R7 - Bank

- **Decision**: `bankDeg` in `JourneyState`, positive = right. On an arc at turn angle θ of θ*:
  `bank = sign × 15° × min(1, θ*/(2 × 15°)) × smoothstep(min(θ, θ* − θ) / 15°)`, 0 elsewhere.
- **Rationale**: Pure, deterministic, identical for all views. Builds and fades smoothly (spec
  FR-011); smaller turns lean less ("sharper turn, larger lean"), never above 15° (SC-005).
- **Alternatives**: physical bank `atan(v²/(g r))` (Santa's speeds are not physical; would always
  max out); computing in the view from heading differences (frame-rate dependent, not pure).

## R8 - Travelled path

- **Decision**: `legsFor` densifies each leg as arc points (one segment per `7.5° × stepKm / 100` of turn, at most `stepKm` apart, so low quality stays light;
  at least 2 segments) followed by the great-circle part; the partial current leg is densified up
  to `s`. Unwrapping and polar alignment stay as today.

## R9 - Time-jump easing (display only)

- **Decision**: `createTurnPresenter()` in the web app keeps the last displayed heading and bank.
  Each frame it moves the displayed heading towards the computed one the short way at up to
  720°/s, and the bank at up to 60°/s, using monotonic frame time. The first frame and view
  re-creation start at the computed value. Position and everything else pass through unchanged.
- **Rationale**: A 180° jump settles in 0.25 s (SC-006, ≤ 0.5 s, still visible at 60 fps); real
  turn rates are a few degrees per second, so normal playback never lags. Keeps the core pure.
- **Alternatives**: detecting jumps explicitly (preview controls, wake) - more coupling, same
  visible result; per-frame low-pass filter (lags in normal playback).

## R10 - 3D roll

- **Decision**: The team's model axes are X = left, Y = up, Z = forward (`fromAxes`). A right-turn
  lean tilts up towards −X, which is a positive rotation about Z: `team.root.rotation.z =
bankDeg × π/180`. `__SANTA_MODEL__` gains `bankDeg` for tests.
- **Rationale**: Rolling inside the model's own frame works the same for the globe and mercator
  matrices without changing `placement.ts` signatures.
