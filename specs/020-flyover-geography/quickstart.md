# Quickstart: Flyover Geography

## Prerequisites

`pnpm install` at the repo root; Docker for the e2e stack.

## Regenerate the place data (only when the script or landmarks change)

```sh
pnpm --filter @santa/route-data places   # downloads Natural Earth, writes data/places.json
```

The script prints the raw and gzip size; it must stay under 600 KB gzip (SC-005).

## Unit tests

```sh
pnpm --filter @santa/core test          # flyover lookup, schema (SC-001 position table)
pnpm --filter @santa/route-data test    # committed places.json validates, size budget, landmarks
pnpm --filter @santa/web test           # panel row, layers plan, basemap paint, landmark card
```

## End to end

```sh
docker compose up -d --build
pnpm --filter @santa/web e2e -- flyover.spec.ts
```

Scenarios (contracts/ui-and-data.md):

- A. Journey time mid-flight over known land: the "Flying over" row reads `<country> · <continent>`
  or `<region> · <country>`; just after the next arrival it is gone.
- B. Globe at zoom 3 (far): `__SANTA_GEO__.rendered()` contains continent or ocean names and no
  region/landmark names.
- C. Zoom 5.5 over Egypt: landmark "Pyramids of Giza" rendered; clicking its point opens the
  landmark card with country and fact; Escape closes it; following stays on.
- D. Same at the 2D view.

## Manual check

`pnpm --filter @santa/web dev`, preview mode, follow on the globe, zoom out to the horizon view:
continents and oceans named; zoom in: seas, ranges, deserts, rivers, landmark icons.
