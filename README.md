# Santa Claus Observer

Watch Santa travel around the world on Christmas Eve, live, on a 2D map or a 3D globe. The app
shows where he is, where he goes next, how many gifts he has delivered and when he reaches your
city. Outside Christmas Eve it counts down to departure and offers a sped-up preview of the whole
journey.

- On the 3D globe Santa flies as an animated 3D sleigh team: a classic red sleigh with a scrolled
  front and curled gold runners, Santa seated on the front bench holding the reins, a big sack of
  presents behind him, eight reindeer in four pairs and Rudolph in front with his glowing red
  nose. Follow Santa tilts the globe to watch it in perspective. The 2D map shows a matching flat
  sleigh picture.
- Every city Santa has visited gets a wrapped gift: a gift picture on the 2D map and a 3D gift
  box on the globe, which pops into place when he arrives.
- The path he has flown is a string of Christmas lights whose red, green, gold and blue bulbs
  twinkle and chase towards him (held still for visitors who prefer reduced motion).
- A Christmas look throughout: red, green and gold colours, festive lettering, holly and
  candy-cane panels, and gentle snowfall that the snowflake button switches off (remembered;
  no snow with reduced motion or on slow devices).
- Santa turns like a flyer: he lands facing the way he came, and after each stop takes off forward
  and swings onto his new course in a smooth arc, the 3D sleigh leaning into the turn. On the
  quickest hops he turns smoothly in place before take-off instead.
- One gift for every person on Earth: the counter ends the night at the world population
  (about 8.3 billion, UN World Population Prospects 2024). Half of the gifts are delivered at the
  stops and half are dropped on the way while Santa flies over land, so the counter climbs between
  stops too. On the 3D globe wrapped gifts tumble from the sleigh and fade away below it.
- Soft jingle bells loop while Santa is out, louder the closer the camera is to him, and softer
  while he is parked at a stop. They start with your
  first tap or key press, pause when the tab is hidden, and the speaker button turns them off
  (remembered in the browser).
- A Santa hat favicon marks the tab, bookmarks and home-screen shortcuts.
- Choose who to observe: Santa or **Ježíšek**, the Czech Christmas gift-bringer (the Christ
  Child). Ježíšek flies the same route on Christmas Eve evening, reaching every stop around 18:00
  local time, from and back to Bethlehem. He is a small child in light on a cloud, with two angels,
  his flown path is a trail of golden stardust, his gifts are wrapped in white, cream and gold, a
  little bell rings for him, and the interface turns night blue, white and gold. The choice is
  remembered in the browser.
- The gift-bringer has a home on the 3D globe. Santa's is a snowy island floating in the sky above
  the North Pole, with a log house, a garage for the sleigh, stables for the reindeer, a lit
  Christmas tree, chimney smoke and three elves. Before the journey the team is parked there; in
  the last 12 seconds of the countdown the doors open, the reindeer line up, the sleigh rolls out
  and the team lifts off, and after the last stop it lands and parks again. Ježíšek's home is a
  small stable on a floating cloud above Bethlehem under the Star of Bethlehem. The 2D map marks
  the home with a picture. The homes have a real-world size: zoom right in to see the elves.
- Day and night are shown as they really are at the shown moment, on the 2D map and the 3D globe:
  the night side is darkened (with city lights in high quality), a soft twilight band follows the
  terminator westward, and the globe's atmosphere glows on the sunlit edge. The 3D sleigh team,
  Ježíšek and the homes are lit from the real sun direction where they are, moonlit at night;
  markers, gifts and labels dim on the night side, while the Christmas lights glow brighter. In
  preview mode it follows the preview's time.
- A first visit opens on satellite imagery on the 3D globe, following Santa from behind. After
  that the app remembers your own choices.
- A short step-by-step guide explains every control on a first visit, in the words of your
  device (touch or mouse and keyboard), for the chosen gift-bringer and only for what you can use
  right now. Closing it is remembered; the "How to use" button next to About (a "?" on phones)
  opens it again.
- Switch the map between the dark night map and real satellite imagery (Sentinel-2 cloudless by
  EOX: free, no key or account), in both the 2D map and the 3D globe. Borders and place names
  stay on top, and the choice is remembered in the browser.
- Move the camera freely on the 3D globe: turn and tilt it with right-drag, Ctrl-drag, two
  fingers or Shift + arrow keys. While following Santa, a plain drag (or the arrow keys) orbits
  around him and he stays in the centre. "Behind Santa" turns the globe with his direction of
  travel, and the compass brings north back up.
- Runs in modern browsers (Chrome, Edge, Firefox, Safari), on desktop and phones.
- Self-hosted with Docker Compose. Built to run on a Raspberry Pi 5.
- No accounts, cookies or tracking. "My location" is worked out on the device: only the chosen
  stop (and your view settings) are remembered in the browser, never your coordinates. Map tiles
  come from OpenFreeMap unless you host them yourself.

## How it works

The journey is computed in the browser from a static route file and the current time. The server
only serves static files, the current time and the runtime map settings, so it needs very little
CPU or memory.

| Path                           | What it is                                                                       |
| ------------------------------ | -------------------------------------------------------------------------------- |
| `apps/web`                     | React + MapLibre GL JS app (one map that switches between 2D and the globe)      |
| `packages/santa-core`          | Pure, clock-injected journey logic: position, next stop, gifts, time sync        |
| `packages/route-data`          | The route (340 stops) and the generator that builds it from GeoNames             |
| `docker/web`, `docker/nginx`   | Nginx image: static files and `<BASE_PATH>/api/time`, `/config.json`, `/healthz` |
| `specs/001-santa-observer-mvp` | Spec, plan, data model, contracts and the validation guide                       |
| `specs/003-santa-3d-sleigh`    | The 3D sleigh team on the globe: spec, design, CC0 asset sources                 |
| `specs/004-satellite-imagery`  | The night map / satellite basemap switch: spec, design, imagery source           |
| `specs/005-free-camera`        | Free camera on the globe: orbit while following, compass, Behind Santa           |
| `specs/006-natural-turns`      | Natural turns between stops: departure arcs, short-hop pivots, banking           |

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
`E2E_BASE_URL` (the app URL with its prefix and a trailing slash) to test another deployment, for
example `http://<pi-address>:8080/santa/` (from another machine, the browser-location test fails
because geolocation needs a secure context).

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

Open `http://<pi-address>:8080/santa/`. The container restarts automatically, runs read-only as
a non-root user with all capabilities dropped, and keeps no visitor data (no access logs). To
update a running deployment: `git pull && docker compose up -d --build`.

### Next to other apps on the Pi

Like the other apps on the Pi, Santa Observer has its own Compose project with its own Nginx, its
own port and its own URL prefix, so nothing overlaps: visitors open
`http://<pi-address>:<WEB_PORT><BASE_PATH>/`. In `.env`:

```bash
WEB_PORT=8080      # a port no other app uses (80 gives http://<pi-address>/santa/ if it is free)
BASE_PATH=/santa   # the URL prefix; build time, so rebuild after a change
```

Then `docker compose up -d --build`. The port's root (`http://<pi-address>:<WEB_PORT>/`)
redirects to the prefix and other paths answer 404. Nginx's configuration is
[`docker/nginx/default.conf.template`](docker/nginx/default.conf.template), rendered from `.env`
when the container starts.

"My location" can use the device's position only on a secure page: browsers offer geolocation
over HTTPS (or on localhost) only. The app is served over plain HTTP, so from other devices
visitors search for their city instead; on the Pi itself the device position works.

Upgrading from a version with the HTTPS mode (Caddy): remove `SITE_ADDRESS` and `HTTPS_PORT` from
`.env`, and after `docker compose up -d --build` delete the unused certificate volume with
`docker volume rm santa-observer_caddy-data` (the prefix is the Compose project name, by default
the clone's directory name; `docker volume ls` lists it).

To build on a faster machine instead and copy the image across:

```bash
pnpm build:arm64                                          # docker buildx, linux/arm64
# with another prefix: BASE_PATH=/xmas pnpm build:arm64 (it does not read .env)
docker save santa-observer-web:arm64 | ssh pi docker load
ssh pi 'docker tag santa-observer-web:arm64 santa-observer-web:latest'
# then on the Pi, in the cloned repository: docker compose up -d --no-build
```

Cross-building needs arm64 emulation (built into Docker Desktop; on Linux install QEMU binfmt).
If your buildx builder does not use the default `docker` driver, add `--load` to the build.

To check the deployment, run `pnpm loadtest -- --url http://<pi-address>:8080/santa/` from your
development machine (not on the Pi, where it would compete for CPU) and watch `docker stats` on
the Pi.

### Configuration (`.env`)

All values are optional. The map settings are served to the browser as `<BASE_PATH>/config.json` and
`MAP_CONNECT_SRC` goes into the Content-Security-Policy header, so after a change run
`docker compose up -d` to recreate the container with the new environment. Values are inserted
into the Nginx configuration verbatim: don't use double or single quotes, backslashes or `$`.

| Variable                   | Default                                                                                          | Purpose                                                                                                  |
| -------------------------- | ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| `BASE_PATH`                | `/santa`                                                                                         | URL prefix of the app (build time: change with `docker compose up -d --build`)                           |
| `WEB_PORT`                 | `8080`                                                                                           | Host port for the app (plain HTTP); one no other app uses                                                |
| `TILES_URL`                | `https://tiles.openfreemap.org/planet`                                                           | TileJSON URL of OpenMapTiles-schema vector tiles                                                         |
| `GLYPHS_URL`               | `https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf`                                    | Font glyphs for map labels                                                                               |
| `MAP_ATTRIBUTION`          | `OpenFreeMap © OpenMapTiles Data from OpenStreetMap`                                             | Attribution shown on the map                                                                             |
| `MAP_CONNECT_SRC`          | `https://tiles.openfreemap.org https://tiles.maps.eox.at`                                        | Origins the browser may load tiles, glyphs and imagery from (CSP `connect-src`, space separated)         |
| `IMAGERY_URL`              | EOX Sentinel-2 cloudless 2024 (`https://tiles.maps.eox.at/...`)                                  | Satellite imagery: raster XYZ tile template (`{z}`, `{x}`, `{y}`), 256 px tiles                          |
| `IMAGERY_ATTRIBUTION`      | `Sentinel-2 cloudless by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2024)` | Shown on the map while the satellite basemap is on                                                       |
| `IMAGERY_MAX_ZOOM`         | `14`                                                                                             | Finest zoom the imagery has (integer 0-22); closer zooms show it enlarged                                |
| `NIGHT_LIGHTS_URL`         | empty (the bundled NASA Black Marble image)                                                      | City lights on the night side: one equirectangular grayscale image; another host needs `MAP_CONNECT_SRC` |
| `NIGHT_LIGHTS_ATTRIBUTION` | empty (`Night lights: NASA Black Marble`)                                                        | Shown on the map for the city lights                                                                     |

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

If the tiles can't be loaded, Santa, the route and the panels still work on a plain background,
and the app shows a notice.

### Satellite imagery

The satellite basemap uses the [Sentinel-2 cloudless](https://s2maps.eu/) mosaic by EOX IT
Services GmbH (contains modified Copernicus Sentinel data). It is free for non-commercial use
under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/), needs no API key or
account, and is about 10 m per pixel: sharp down to city level, softer when zoomed in further.
Night map visitors download no imagery.

Upgrading with an existing `.env` that sets `MAP_CONNECT_SRC`: add `https://tiles.maps.eox.at`
to it, or the browser blocks the imagery (the container logs a warning at start).

To use another source, set `IMAGERY_URL`, `IMAGERY_ATTRIBUTION` and `IMAGERY_MAX_ZOOM`, and add
its origin to `MAP_CONNECT_SRC`. Check that its terms allow your use. If the imagery can't be
loaded, Santa, the route, borders and labels stay on a dark background and the app shows a
notice once.

## Updating the route

Because the route is relative to local midnight, it doesn't need to change each year.
Regenerate it only to refresh the data (for example after changes to capitals or time zones):

```bash
pnpm --filter @santa/route-data generate 2027   # needs `unzip`; downloads GeoNames into .cache/
pnpm verify                                      # the route is validated by the tests
```

Generation ends with the enrichment step, which can also run on its own:

```bash
pnpm --filter @santa/route-data enrich   # downloads Natural Earth land into .cache/
```

It sets the world population figure, scales the stop gifts to half of it and marks where each
flown leg crosses land (from Natural Earth coastlines), which is where gifts are dropped in flight.

Review and commit `packages/route-data/data/route.json` and `route-meta.json` like code, then
rebuild the image.

## Data and licences

- Places: [GeoNames](https://www.geonames.org/) cities1000 and country info, CC BY 4.0.
- Map: [OpenFreeMap](https://openfreemap.org/), © [OpenMapTiles](https://openmaptiles.org/),
  data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors.
- 3D sleigh team: the reindeer is a CC0 model by Quaternius (stag), listed with its source and
  changes in `apps/web/src/map/model/assets/CREDITS.md`; the sleigh, Santa, reins and sack are
  built by the app. The model files must
  stay within 1 MB together; a unit test (`credits.test.ts`) enforces the budget and the credits.
- Festive lettering: [Mountains of Christmas](https://fonts.google.com/specimen/Mountains+of+Christmas)
  by Tart Workshop, Apache License 2.0, bundled with the app.
- City lights: NASA Black Marble 2016 (VIIRS) from
  [NASA GIBS](https://earthdata.nasa.gov/gibs), public domain, reduced to a city-lights mask
  (`apps/web/public/textures/README.md`). The sun's position is computed in the app.
- Land and sea: [Natural Earth](https://www.naturalearthdata.com/) 10m land, public domain
  (used when generating the route only).
- World population: UN World Population Prospects 2024, medium variant.
- Jingle bells:
  [Soft Jingle Bells 01](https://pixabay.com/sound-effects/film-special-effects-soft-jingle-bells-01-439600/)
  by Dragon Studio on Pixabay, under the
  [Pixabay Content License](https://pixabay.com/service/license-summary/) (free use in the app, no
  standalone redistribution), listed in `apps/web/src/audio/assets/CREDITS.md`. Shipped audio must
  stay under 1 MB; `apps/web/src/audio/credits.test.ts` enforces the budget and the credit.
- Ježíšek's little bell: synthesised for this app by `apps/web/scripts/make-little-bell.ts`,
  dedicated to the public domain (CC0 1.0).
- Favicon: a hand-drawn Santa hat (`apps/web/public/favicon.svg`); the 180 px touch icon is
  rendered from it with `node scripts/render-touch-icon.mjs`.
- The About dialog in the app lists the same attributions.
