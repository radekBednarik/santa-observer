# Quickstart: Satellite Imagery Basemap

## Prerequisites

`pnpm install` at the repo root; Docker for the composed-stack checks.

## Automated checks

```bash
pnpm format:check && pnpm verify            # lint, typecheck, unit tests, critical audit
docker compose up -d --build --wait         # e2e runs against the composed stack
pnpm --filter @santa/web e2e                 # e2e incl. e2e/basemap.spec.ts (imagery stubbed, no network)
```

## Manual validation (real imagery)

1. `docker compose up -d --build`, open `http://localhost:8080/santa/`.
2. Switch to **3D globe**, press **Satellite**: the globe shows satellite imagery within ~3 s
   (SC-002); borders and country names stay readable; the attribution lists EOX / Copernicus and
   OpenFreeMap (FR-010).
3. Turn on **Follow Santa** (or start a preview): Santa keeps moving, camera keeps following; the
   3D sleigh model still shows (FR-004).
4. Switch to **2D map**: still satellite (FR-003). Reload: still satellite (FR-008).
5. Zoom in to a city past zoom 14: imagery is enlarged, never blank (FR-013).
6. Press **Night map**: the dark map returns; the EOX credit disappears.
7. DevTools → block `tiles.maps.eox.at`, reload, press Satellite: dark background, Santa, route,
   labels remain; one "Satellite imagery couldn't be loaded" notice (FR-012).
8. Check the response headers: CSP `connect-src` lists `https://tiles.maps.eox.at` and nothing
   else new (FR-015).

## Swapping the source (operator)

Set `IMAGERY_URL`, `IMAGERY_ATTRIBUTION`, `IMAGERY_MAX_ZOOM` and add the new origin to
`MAP_CONNECT_SRC` in `.env`, then `docker compose up -d` (no rebuild).
