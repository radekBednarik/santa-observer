# Santa Claus Observer

Watch Santa travel around the world on Christmas Eve, live, on a 2D map or a 3D globe. The app
shows where he is, where he goes next, how many gifts he has delivered and when he reaches your
city. Outside Christmas Eve it counts down to departure and offers a sped-up preview of the whole
journey.

- Runs in modern browsers (Chrome, Edge, Firefox, Safari), on desktop and phones.
- Self-hosted with Docker Compose. Built to run on a Raspberry Pi 5.
- No accounts, cookies or tracking. "My location" works on the device: only the chosen stop is
  remembered in the browser, never your coordinates.

## How it works

The journey is computed in the browser from a static route file and the current time. The server
only serves files and the current time, so it needs very little CPU or memory.

| Path                           | What it is                                                                           |
| ------------------------------ | ------------------------------------------------------------------------------------ |
| `apps/web`                     | React + MapLibre GL JS app (one map that switches between 2D and the globe)          |
| `packages/santa-core`          | Pure, clock-injected journey logic: position, next stop, gifts, time sync            |
| `packages/route-data`          | The route (340 stops) and the generator that builds it from GeoNames                 |
| `docker/web`                   | Caddy image: static files, `/api/time`, `/config.json`, `/healthz`, security headers |
| `specs/001-santa-observer-mvp` | Spec, plan, data model, contracts and the validation guide                           |

The route is stored relative to each stop's local midnight on 25 December, so the same file works
every year.

## Development

Requirements: Node.js 26 (see `.nvmrc`), pnpm 12 and Docker with Compose v2. Node 26 no longer
bundles Corepack, so install pnpm directly:

```bash
npm install -g pnpm@12.26.0
pnpm install --frozen-lockfile
pnpm dev                 # Vite dev server for apps/web
```

Useful commands:

| Command                       | What it does                                                             |
| ----------------------------- | ------------------------------------------------------------------------ |
| `pnpm verify`                 | Lint, typecheck and unit tests for every package (run before committing) |
| `pnpm e2e`                    | Playwright tests against `http://localhost:8080` (start the stack first) |
| `E2E_ALL_BROWSERS=1 pnpm e2e` | The same in Chromium, Firefox and WebKit                                 |
| `pnpm audit`                  | Fails on any critical vulnerability in dependencies                      |
| `pnpm scan`                   | Trivy scan of the container image (critical findings fail)               |
| `pnpm loadtest`               | 200 visitors for 60 s against the running stack (SC-006)                 |
| `pnpm format`                 | Prettier over the repository                                             |

A pre-commit hook (lefthook) runs Prettier and ESLint on staged files.

Development is test-driven for the critical paths: journey maths, time sync, route validation,
preferences and the main user flows. See `specs/001-santa-observer-mvp/quickstart.md` for the
full validation scenarios.

## Deploying on a Raspberry Pi 5

Use a 64-bit OS with Docker and Compose v2. On the Pi:

```bash
git clone <this repository> santa-observer && cd santa-observer
cp .env.example .env      # optional: change the port or the map tiles
docker compose up -d --build
docker compose ps         # web should become "healthy"
```

Open `http://<pi-address>:8080`. The container restarts automatically, runs read-only as a
non-root user with all capabilities dropped, and keeps no data.

To build on a faster machine instead and copy the image across:

```bash
pnpm build:arm64                                          # docker buildx, linux/arm64
docker save santa-observer-web:arm64 | ssh pi docker load
ssh pi 'docker tag santa-observer-web:arm64 santa-observer-web:latest'
# then on the Pi: docker compose up -d --no-build
```

Check the deployment with `pnpm loadtest -- --url http://<pi-address>:8080` and `docker stats`.

### Configuration (`.env`)

All values are optional. The container serves them to the browser as `/config.json`, so after a
change run `docker compose up -d` to recreate it with the new environment. Don't use double
quotes or backslashes.

| Variable          | Default                                                       | Purpose                                                                                 |
| ----------------- | ------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `WEB_PORT`        | `8080`                                                        | Host port for the app                                                                   |
| `TILES_URL`       | `https://tiles.openfreemap.org/planet`                        | TileJSON URL of OpenMapTiles-schema vector tiles                                        |
| `GLYPHS_URL`      | `https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf` | Font glyphs for map labels                                                              |
| `MAP_ATTRIBUTION` | `OpenFreeMap © OpenMapTiles Data from OpenStreetMap`          | Attribution shown on the map                                                            |
| `MAP_CONNECT_SRC` | `https://tiles.openfreemap.org`                               | Origins the browser may load tiles and glyphs from (CSP `connect-src`, space separated) |

### Using self-hosted map tiles

By default the map uses the free public OpenFreeMap tiles; no API key is needed. To serve your
own tiles (for example a regional extract on the Pi), run any server that offers the
OpenMapTiles vector schema through a TileJSON URL, then point the app at it:

```bash
TILES_URL=https://tiles.example.home/planet
GLYPHS_URL=https://tiles.example.home/fonts/{fontstack}/{range}.pbf
MAP_CONNECT_SRC=https://tiles.example.home
MAP_ATTRIBUTION=© OpenMapTiles © OpenStreetMap contributors
```

Every host in `TILES_URL`, `GLYPHS_URL` and the tile URLs inside the TileJSON must be listed in
`MAP_CONNECT_SRC`, or the browser's content security policy will block it. Keep the attribution
your tile data requires.

If the tiles can't be loaded, Santa, the route and the panels still work on a plain background,
and the app shows a notice.

## Updating the route

Because the route is relative to local midnight, it doesn't need to change each year.
Regenerate it only to refresh the data (for example after changes to capitals or time zones):

```bash
pnpm --filter @santa/route-data generate 2027   # needs `unzip`; downloads GeoNames into .cache/
pnpm verify                                      # the route is validated by the tests
```

Review and commit `packages/route-data/data/route.json` and `route-meta.json` like code, then
rebuild the image.

## Data and licences

- Places: [GeoNames](https://www.geonames.org/) cities1000 and country info, CC BY 4.0.
- Map: [OpenFreeMap](https://openfreemap.org/), © [OpenMapTiles](https://openmaptiles.org/),
  data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors.
- The About dialog in the app lists the same attributions.
