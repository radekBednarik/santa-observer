# Santa Claus Observer

Watch Santa travel around the world on Christmas Eve, live, on a 2D map or a 3D globe. The app
shows where he is, where he goes next, how many gifts he has delivered and when he reaches your
city. Outside Christmas Eve it counts down to departure and offers a sped-up preview of the whole
journey.

- Runs in modern browsers (Chrome, Edge, Firefox, Safari), on desktop and phones.
- Self-hosted with Docker Compose. Built to run on a Raspberry Pi 5.
- No accounts, cookies or tracking. "My location" is worked out on the device: only the chosen
  stop (and your view settings) are remembered in the browser, never your coordinates. Map tiles
  come from OpenFreeMap unless you host them yourself.

## How it works

The journey is computed in the browser from a static route file and the current time. The server
only serves static files, the current time and the runtime map settings, so it needs very little
CPU or memory.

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
pnpm dev                 # Vite dev server: http://localhost:5173/santa/
```

Useful commands:

| Command                       | What it does                                                                                                     |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `pnpm verify`                 | Lint, typecheck and unit tests for every package (run before committing)                                         |
| `pnpm e2e`                    | Playwright tests against `http://localhost:8080/santa/` (start the stack first; `E2E_BASE_URL` overrides)        |
| `E2E_ALL_BROWSERS=1 pnpm e2e` | The same in Chromium, Firefox and WebKit                                                                         |
| `pnpm run audit`              | Fails on any critical vulnerability in dependencies (`pnpm audit` alone is pnpm's built-in at its default level) |
| `pnpm scan [image]`           | Trivy scan of the built image (`santa-observer-web:latest` by default); critical findings fail                   |
| `pnpm loadtest`               | 200 visitors arriving and watching, against the running stack (SC-006)                                           |
| `pnpm format`                 | Prettier over the repository                                                                                     |

Before the first E2E run, install the browsers with
`pnpm --filter @santa/web exec playwright install --with-deps chromium` (add `firefox webkit`
for all browsers) and start the stack from the current code with `docker compose up -d --build`. Set
`E2E_BASE_URL` to test another deployment, for example the Pi behind HTTPS (over plain HTTP from another machine, the browser-location test fails because geolocation needs a secure context; add `E2E_IGNORE_HTTPS_ERRORS=1` for a local name, whose CA the test browsers do not trust).

A pre-commit hook (lefthook) runs Prettier and ESLint on staged files, and a pre-push hook runs
`pnpm verify` and `pnpm build` on the working tree (the audit in `verify` needs network access).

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

Open `http://<pi-address>:8080/santa/` (or, behind the Pi's shared reverse proxy,
`http://<pi-address>/santa/`, see below). The container restarts automatically, runs read-only as a
non-root user with all capabilities dropped, and keeps no visitor data (only Caddy's certificates
and keys, in the `caddy-data` volume). To update a running deployment:
`git pull && docker compose up -d --build`.

"My location" can use the device's position only on a secure page: browsers offer geolocation
over HTTPS (or on localhost) only. Over plain HTTP from another device, visitors can still search
for their city. To offer "Use my location", switch the container to HTTPS mode in `.env`:

```bash
SITE_ADDRESS=santa.home.arpa   # the hostname visitors use
WEB_PORT=80                    # HTTP, redirects to HTTPS
HTTPS_PORT=443
```

- With a **public name** (DNS pointing at your network, ports 80 and 443 forwarded to the Pi),
  Caddy gets a Let's Encrypt certificate automatically.
- With a **local name**, Caddy issues its own certificate. The Pi's mDNS name
  (`raspberrypi.local`, or whatever its hostname is) needs no DNS setup on most devices (they resolve mDNS names); `*.home.arpa` and
  `*.internal` names need router DNS or hosts entries. (`*.localhost` does not work for other
  devices: browsers resolve it to themselves.) Copy Caddy's root certificate with
  `docker compose cp web:/data/caddy/pki/authorities/local/root.crt santa-root.crt` and trust it
  on visitors' devices.

In HTTPS mode, visitors open `https://<SITE_ADDRESS>/santa/`; plain HTTP redirects there (port 443, so
keep `WEB_PORT=80` and `HTTPS_PORT=443`), and links by IP address no longer work. With another
`HTTPS_PORT`, visitors must open `https://<SITE_ADDRESS>:<port>/santa/` directly.

Caddy keeps its certificates and keys (including its local CA) in the `caddy-data` volume; no
visitor data is stored. Keep the volume across upgrades (`git pull && docker compose up -d
--build` does) and do not run `docker compose down -v`: a new volume means a new local CA, so
every device would have to trust the new root certificate again, and repeated Let's Encrypt
requests can hit rate limits. Leave `SITE_ADDRESS` at `:8080` for plain HTTP.

To build on a faster machine instead and copy the image across:

```bash
pnpm build:arm64                                          # docker buildx, linux/arm64
docker save santa-observer-web:arm64 | ssh pi docker load
ssh pi 'docker tag santa-observer-web:arm64 santa-observer-web:latest'
# then on the Pi, in the cloned repository: docker compose up -d --no-build
```

Cross-building needs arm64 emulation (built into Docker Desktop; on Linux install QEMU binfmt).
If your buildx builder does not use the default `docker` driver, add `--load` to the build.

To check the deployment, run `pnpm loadtest -- --url http://<pi-address>:8080/santa/` from your
development machine (not on the Pi, where it would compete for CPU) and watch `docker stats` on
the Pi.

### Behind a shared reverse proxy

On a Pi that already serves other apps through one Nginx at `http://<pi-address>/<name>/` (for
example `/wizard/`), Santa Observer gets its own prefix, `/santa` by default. The app serves every
path under that prefix, so the proxy forwards it unchanged:

1. In `.env`, keep or change `BASE_PATH` (default `/santa`) and set `WEB_PORT` to a port no
   other app uses. Run `docker compose up -d --build`.
2. Copy the two `location` blocks from
   [`docker/nginx/santa-observer.locations.template`](docker/nginx/santa-observer.locations.template)
   into the shared Nginx's `server { }` block, replacing `${BASE_PATH}` with your `BASE_PATH` and
   `${SANTA_UPSTREAM}` with the app's address, without a path:
   - Nginx installed on the Pi itself: `http://127.0.0.1:<WEB_PORT>`.
   - Nginx in another Compose project: `http://<pi-lan-ip>:<WEB_PORT>`, or
     `http://host.docker.internal:<WEB_PORT>` after adding
     `extra_hosts: ['host.docker.internal:host-gateway']` to that proxy service.

   With the defaults the result is:

   ```nginx
   location = /santa {
       proxy_pass http://127.0.0.1:8080;
       proxy_redirect off;
       proxy_set_header Host $host;
   }

   location /santa/ {
       proxy_pass http://127.0.0.1:8080;
       proxy_redirect off;
       proxy_http_version 1.1;
       proxy_set_header Host $host;
       proxy_set_header X-Real-IP $remote_addr;
       proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
       proxy_set_header X-Forwarded-Proto $scheme;
       proxy_set_header X-Forwarded-Host $host;
   }
   ```

   Keep `proxy_pass` without a trailing slash or path: a URI there makes Nginx strip the prefix
   and the app answers 404.

3. Check and reload the proxy (`nginx -t && nginx -s reload`, or the same through
   `docker compose exec` in its project), then open `http://<pi-address>/santa/`. The other apps
   are untouched: the blocks match only `/santa` and `/santa/...`.

To try this locally, `docker compose -f compose.yaml -f compose.proxy.yaml up -d --build` adds
a stand-in proxy on port 8081 (`http://localhost:8081/santa/`) built from the same template; CI
runs the end-to-end tests through it. Opened directly, the container's root
(`http://<pi-address>:8080/`) redirects to the prefix and other paths answer 404.

"Use my location" needs HTTPS when visitors are not on the Pi itself (see above); behind a shared
proxy, terminate TLS there.

### Configuration (`.env`)

All values are optional. The map settings are served to the browser as `<BASE_PATH>/config.json` and
`MAP_CONNECT_SRC` goes into the Content-Security-Policy header, so after a change run
`docker compose up -d` to recreate the container with the new environment. Don't use double
quotes or backslashes.

| Variable          | Default                                                       | Purpose                                                                                 |
| ----------------- | ------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `BASE_PATH`       | `/santa`                                                      | URL prefix of the app (build time: change with `docker compose up -d --build`)          |
| `WEB_PORT`        | `8080`                                                        | Host port for the app                                                                   |
| `SITE_ADDRESS`    | `:8080`                                                       | `:8080` for plain HTTP, or a hostname for HTTPS mode (see above)                        |
| `HTTPS_PORT`      | `8443`                                                        | Host port for HTTPS mode                                                                |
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
your tile data requires. The map style uses the `water`, `park`, `boundary` and `place` source
layers and the `Noto Sans Regular` font stack, so your tiles and glyph server must provide them.
If the app is served over HTTPS, the tile and glyph servers must be too, or browsers block them
as mixed content.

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
