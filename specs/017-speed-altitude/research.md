# Research: Speed and Altitude Readouts

## R1. Where the readout is computed

- **Decision**: a pure `flightReadout(...)` in `packages/santa-core/src/journey/flight.ts`, called by
  `getJourneyState`, which adds `flight: { speedKmh, altitudeM }` to `JourneyState` in every phase.
- **Rationale**: Constitution I/II: views must not re-implement journey logic. `getJourneyState`
  already has the leg, its timing, the pit stop and the elapsed time at hand, so the readout costs a
  few multiplications. The ticker's snapshot and `window.__SANTA_STATE__` pick it up for free, so the
  panel, the text-only view and the e2e tests read the same value.
- **Alternatives**: a separate selector computed in the panel from (route, year, now): duplicates
  leg-index and pit-stop logic outside the core, rejected. A new store slice: more wiring, no gain.

## R2. The profile

- **Flight parts**: without a pit stop, one part `[0, legMs]` of the leg (ms after take-off). With a
  pit stop at `stopAt = startInLegMs(pit, legMs)` lasting `parkedMs`: parts `[0, stopAt]` and
  `[stopAt + parkedMs, legMs]`; inside the parked window both values are 0 (matches the parked
  branch of `getJourneyState`).
- **Ramp**: `ramp = min(120 s, partMs / 3)`; `envelope = min(ease(t / ramp), ease((T - t) / ramp))`
  with `t` the time into the part and `T` its length, `ease(x) = smoothstep(clamp(x, 0, 1))`
  (`3x² - 2x³`). Its slope peaks at 1.5 / ramp, so a part of 30 s or more (ramp ≥ 10 s) changes by at
  most 15% of cruise per second (SC-004 ≤ 20%).
- **Cruise speed**: `leg.totalKm / ((legMs - parkedMs) / 3.6e6)` km/h, exactly the even speed
  `legPathFraction` moves the sleigh at (FR-004).
- **Cruise altitude**: `clamp(10 · leg.totalKm, 300, 10,000)` m (FR-005), the same for both parts.
- **Rejected**: piecewise-linear ramps (visible corners in the numbers); exponential climb (never
  reaches cruise on short parts).

## R3. Air-drop dip

- **Decision**: `airDropOnLeg(route, leg)` (memoised `WeakMap`, like `pitStopOnLeg`) gives the air
  drop of the current leg; it starts at `startInLegMs(drop, legMs)` and lasts `durationSeconds`.
  `dip(s)` with `s` seconds since its start: `ease(s / 25)` up to 25 s (fly-in), 1 until
  `duration - 25` (lower, drink, raise), `ease((duration - s) / 25)` in the fly-away, 0 outside.
  The 25 s come from `AIR_DROP_PHASES` (first and last phase), not a literal.
- **Combination** (FR-008): `speed = cruise · min(envelope, 1 - 0.4 · dip)`,
  `altitude = cruise · min(envelope, 1 - 0.3 · dip)`. Taking the minimum means the dip can never
  lift a value above the ramp near a take-off or landing.
- **Rejected**: multiplying the two factors (a dip during a ramp would double-dip and make the
  readout wobble down then up during a climb).

## R4. Formatting and panel

- **Decision**: `formatSpeed(kmh, locale?)` → `"23,140 km/h"`, `formatAltitude(m, locale?)` →
  `"8,350 m"`: `Math.round(x / 10) * 10` through `Intl.NumberFormat(locale)` (same pattern as
  `formatGifts`), `-0` and non-finite values shown as 0. Rows "Speed" and "Altitude" after
  "Arrives in" with test ids `info-speed` and `info-altitude`.
- **Rationale**: rounding is presentation, so the core keeps raw numbers (tests can check cruise
  exactly). The `<dl>` of facts already gives labels to assistive technology (FR-012).
- **Phone layout**: the panel becomes two rows taller. `useSheetHeight` already measures the panel,
  so the bottom sheet adapts; the e2e mobile spec covers 360/412 px.

## R5. Parked and outside the journey

- `at-stop`, the pit-stop parked window, `pre-departure` and `returned` all give
  `{ speedKmh: 0, altitudeM: 0 }` (a shared frozen constant). The panel is not rendered before
  departure or after return (unchanged).
