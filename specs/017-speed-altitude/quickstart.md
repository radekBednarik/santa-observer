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
