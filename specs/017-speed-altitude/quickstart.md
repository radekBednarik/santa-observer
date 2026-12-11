# Quickstart: Speed and Altitude Readouts

## Prerequisites

`pnpm install`; Docker for the e2e stack.

## Unit and component checks

```bash
pnpm --filter @santa/core test -- flight state   # profile, parts, dip, phases
pnpm --filter @santa/web test -- format InfoPanel             # rounding, rows and order
pnpm verify
```

## End-to-end

```bash
docker compose up -d --build
pnpm e2e -- flight-readout
```

Scenarios (see [contract](./contracts/flight-readout.md)):

- **A – cruise**: fixed time mid-leg on a long leg. `info-speed` equals
  `formatSpeed(__SANTA_STATE__.flight.speedKmh)` and is > 0; `info-altitude` is non-zero.
- **B – parked**: fixed time during a delivery (`phase === 'at-stop'`). Both rows read
  `0 km/h` and `0 m`.

## Manual check

Open `/santa/?preview` (or set a fixed time), follow the gift-bringer at 60× and watch the numbers
climb after a take-off, hold at cruise and fall to 0 at the next stop.

## Results (2026-12-11)

- `pnpm verify`: 9/9 turbo tasks green (santa-core 411 tests, web 1,408), audit: no known
  vulnerabilities; `pnpm format:check` clean.
- e2e (full suite, run alone against the rebuilt compose stack): 134 passed, including
  `flight-readout.spec.ts` and `mobile.spec.ts` (360/412 px and landscape).
- The taller summary panel left the only nearby stop too close to its edge in
  `preview-layout.spec.ts` at 640x800; that spec now previews 1.5 simulated hours in (was 1 h),
  where stops are tappable at all 7 sizes.
- `sleigh-model.spec.ts` "does not catch clicks meant for a stop" raced its own clock under a
  loaded suite (`pauseAt` 100 ms ahead landed in the past, on `main` too); it now pauses 1 s ahead.
- SC-006 (frame rate): the readout is a few arithmetic operations per frame inside
  `getJourneyState` and two text rows updated once per second; no rendering work is added, so no
  separate measurement was taken.
- Independent reviews: core commit and panel commit, no issues at confidence ≥ 80; one suggested
  test (readout vs. actual map speed) added.
