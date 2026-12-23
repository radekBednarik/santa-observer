# Santa Claus Observer

**🎅 Watch it live: [santa-observer.bednarik-radek.workers.dev](https://santa-observer.bednarik-radek.workers.dev/)**

Track Santa's sleigh around the world on Christmas Eve, live, on a 2D map or a 3D globe. See where
he is, where he's dashing off to next, how many presents have landed and when he'll reach your
rooftop. The rest of the year it counts down to take-off and lets you sneak a sped-up peek at the
whole journey.

Self-hosted with Docker Compose, and happy on a Raspberry Pi 5. Or publish it for free on
Cloudflare Workers straight from GitHub. Same app, same behaviour, two ways to run it.

## What's in the stocking

- **A real 3D sleigh team.** Santa at the reins, a bulging sack of presents, eight reindeer and
  Rudolph's glowing nose out front. They bank into turns like proper flyers. "Follow Santa" tilts
  the globe so you can chase them; the 2D map has a matching sleigh picture.
- **A present for everyone on Earth.** About 8.3 billion of them. Half are delivered at the 340
  stops, half tumble from the sleigh over land, so the counter never stops ticking. Every visited
  city gets a wrapped gift that pops into place.
- **How fast and how high.** The journey summary shows his speed in km/h and his altitude in
  metres: climbing after every take-off, cruising up to 10,000 m on long legs, dipping for the
  eggnog hand-over, and 0 on the rooftops.
- **What's down there?** "Flying over" in the journey summary names the country and continent, the
  sea or the desert below him ("Sahara · Libya", "Mediterranean Sea"). From high above, the globe
  names the continents and oceans; closer in (also in the tilted view where the curvature shows)
  the seas, mountain ranges, deserts, rivers and about 60 famous landmarks. Tap a landmark for a
  short fact and a photo of the place.
- **A guided tour on the way.** While you follow him over the globe, tiles about the landmarks in view
  open by themselves, one after the other, with the place highlighted on the globe. The monument
  button turns this off; phones stay uncluttered.
- **Funny encounters on the way.** About every two hours something odd turns up beside the
  sleigh: fighter jets fly an honour escort, a UFO beams down for a look, the other gift-bringer
  waves through a portal from a parallel world, a stork courier races by with its bundle, the
  space station crew flash a hello, a V of geese tags along and Santa catches a lost party
  balloon. Every kind happens at least once a night, the same for everyone. The panel teases
  "next in…" without spoiling what, and "Encounters" lists the ones so far. While you follow him on
  the globe, the camera moves in on him and his visitors, as it does for his drinks.
- **A trail of twinkling Christmas lights** marks the path he has flown.
- **Santa's workshop at the North Pole.** A snowy island floating in the sky with a log house,
  reindeer stables, a lit tree, chimney smoke and three elves (zoom right in). In the last 12
  seconds of the countdown the doors open and the team takes off.
- **Or watch Ježíšek**, the Czech gift-bringer: a child of light on a cloud with two angels, a trail
  of golden stardust, white-and-gold gifts and a little bell. He leaves his stable above Bethlehem
  and reaches every stop around 18:00 local time.
- **Real day and night.** The night side darkens, city lights glow, twilight sweeps westward and the
  sleigh is moonlit after dark.
- **Night map or satellite view**, on both the map and the globe.
- **Fly the camera yourself.** Orbit around Santa, ride "Behind Santa", or spin north back up with
  the compass.
- **Festive music, faint bells and snowfall.** Eight calm pieces by real composers play in the
  background, with a distant jingle or chime now and then. Each has an off switch, and
  reduced-motion settings are respected.
- **"When does he reach me?"** Search for your city or use "My location", worked out on your
  device and never stored.
- **A friendly guide** explains every control on your first visit. "How to use" ("?" on phones)
  brings it back.
- Works in Chrome, Edge, Firefox and Safari, on desktop and phones. No accounts, cookies or
  tracking.

## Deploy

Two targets, both from this repository:

- **Your own machine** (e.g. a Raspberry Pi 5) with Docker Compose: below.
- **Cloudflare Workers** (free plan), built and published by Cloudflare's GitHub integration:
  [Deploy to Cloudflare](#deploy-to-cloudflare).

Needs a 64-bit OS with Docker and Compose v2.

```bash
git clone <this repository> santa-observer && cd santa-observer
cp .env.example .env      # optional: port, URL prefix, map tiles
docker compose up -d --build
docker compose ps         # wait for "healthy"
```

Open `http://<host>:8080/santa/`. To update: `git pull && docker compose up -d --build`.

- The container restarts automatically, runs read-only as a non-root user with all capabilities
  dropped, and keeps no visitor data (no access logs).
- The port's root redirects to the prefix; other paths return 404. Each app on the host gets its
  own `WEB_PORT` and `BASE_PATH`.
- The app is served over plain HTTP. Browsers allow geolocation only over HTTPS or on localhost, so
  visitors on other devices search for their city instead.

### Configuration (`.env`)

All values are optional. After a change run `docker compose up -d` (add `--build` for
`BASE_PATH`). Values go into the Nginx configuration verbatim: no quotes, backslashes or `$`.

| Variable                   | Default                                                                                          | Purpose                                                                                |
| -------------------------- | ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------- |
| `BASE_PATH`                | `/santa`                                                                                         | URL prefix (build time); not `/` (the site root is for Cloudflare)                     |
| `WEB_PORT`                 | `8080`                                                                                           | Host port (plain HTTP)                                                                 |
| `TILES_URL`                | `https://tiles.openfreemap.org/planet`                                                           | TileJSON URL of OpenMapTiles-schema vector tiles                                       |
| `GLYPHS_URL`               | `https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf`                                    | Font glyphs for map labels                                                             |
| `MAP_ATTRIBUTION`          | `OpenFreeMap © OpenMapTiles Data from OpenStreetMap`                                             | Map attribution                                                                        |
| `MAP_CONNECT_SRC`          | `https://tiles.openfreemap.org https://tiles.maps.eox.at`                                        | Origins allowed for tiles, glyphs and imagery (CSP `connect-src`, space separated)     |
| `IMAGERY_URL`              | EOX Sentinel-2 cloudless 2024 (`https://tiles.maps.eox.at/...`)                                  | Satellite imagery: raster XYZ template (`{z}`, `{x}`, `{y}`), 256 px tiles             |
| `IMAGERY_ATTRIBUTION`      | `Sentinel-2 cloudless by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2024)` | Imagery attribution                                                                    |
| `IMAGERY_MAX_ZOOM`         | `14`                                                                                             | Finest imagery zoom (integer 0-22)                                                     |
| `NIGHT_LIGHTS_URL`         | empty (bundled NASA Black Marble)                                                                | City lights: one equirectangular grayscale image; another host needs `MAP_CONNECT_SRC` |
| `NIGHT_LIGHTS_ATTRIBUTION` | empty (`Night lights: NASA Black Marble`)                                                        | City lights attribution                                                                |

**Self-hosted tiles.** Any server offering the OpenMapTiles schema through TileJSON works. It must
provide the `water`, `park`, `boundary` and `place` layers and the `Noto Sans Regular` font stack.
Every host in `TILES_URL`, `GLYPHS_URL` and the TileJSON's tile URLs must be in `MAP_CONNECT_SRC`:

```bash
TILES_URL=https://tiles.example.home/planet
GLYPHS_URL=https://tiles.example.home/fonts/{fontstack}/{range}.pbf
MAP_CONNECT_SRC=https://tiles.example.home
MAP_ATTRIBUTION=© OpenMapTiles © OpenStreetMap contributors
```

**Satellite imagery.** The default [Sentinel-2 cloudless](https://s2maps.eu/) mosaic (about 10 m
per pixel) needs no key and is free for non-commercial use under
[CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). For another source set the
`IMAGERY_*` variables and add its origin to `MAP_CONNECT_SRC`.

If tiles or imagery fail to load, the app keeps working on a plain background and shows a notice.

### Building on another machine

```bash
pnpm build:arm64                                          # docker buildx, linux/arm64
# other prefix: BASE_PATH=/xmas pnpm build:arm64 (does not read .env)
docker save santa-observer-web:arm64 | ssh pi docker load
ssh pi 'docker tag santa-observer-web:arm64 santa-observer-web:latest'
# on the Pi, in the cloned repository: docker compose up -d --no-build
```

Needs arm64 emulation (built into Docker Desktop; QEMU binfmt on Linux). Add `--load` if your
buildx builder does not use the `docker` driver.

### Upgrading older deployments

- `.env` sets `MAP_CONNECT_SRC`: add `https://tiles.maps.eox.at`, or imagery is blocked (the
  container logs a warning).
- Coming from the Caddy HTTPS mode: remove `SITE_ADDRESS` and `HTTPS_PORT` from `.env`, rebuild,
  then `docker volume rm santa-observer_caddy-data` (prefix = Compose project name, see
  `docker volume ls`).

### Load check

From another machine: `pnpm loadtest -- --url http://<host>:8080/santa/`, and watch `docker stats`
on the host.

## Deploy to Cloudflare

The same build runs on [Cloudflare Workers](https://developers.cloudflare.com/workers/) at the site
root, e.g. `https://santa-observer.<your-subdomain>.workers.dev/`. The built app is served as
static assets. A small Worker (`apps/edge`) answers the server time, the map configuration and the
health check, and sets the same security headers and caching as the Pi's Nginx. Hashed files
(`/assets/*`, `/data/*`) are served without running the Worker, so they don't count against the
free plan's 100,000 Worker requests a day. The exception is the map's web worker script, which
has to carry your own map origins. A first visit costs about a dozen Worker requests: the page,
the time and configuration, the map worker, icons and the night-lights texture.

### Connect the repository (once)

1. In the Cloudflare dashboard: **Workers & Pages → Create → Import a repository**, pick this
   GitHub repository and allow the Cloudflare GitHub app to read it.
2. Project settings:

   | Setting                              | Value                                                                           |
   | ------------------------------------ | ------------------------------------------------------------------------------- |
   | Project (Worker) name                | `santa-observer` (must match `name` in `apps/edge/wrangler.jsonc`)              |
   | Production branch                    | `main`                                                                          |
   | Root directory                       | `apps/edge` (where `wrangler.jsonc` lives; the build sees the whole repository) |
   | Build command                        | empty (the deploy command builds)                                               |
   | Deploy command                       | `pnpm cf:deploy`                                                                |
   | Builds for non-production branches   | on                                                                              |
   | Non-production branch deploy command | `pnpm cf:preview`                                                               |
   | Build variable `NODE_VERSION`        | `26` (only if the build log shows an older Node.js)                             |

3. Save and deploy. Cloudflare installs the workspace's dependencies with the pnpm version in
   `package.json`, builds the app with `BASE_PATH=/` and publishes it. (`pnpm cf:deploy` and
   `pnpm cf:preview` exist in `apps/edge` and at the repository root, so either root directory
   works.) From now on every push to `main`
   updates production, with nothing to run by hand.

No Cloudflare token or account id is stored in the repository or in GitHub. GitHub CI only builds
and tests the Worker locally (`pnpm cf:check`, plus a smoke test on the local Workers runtime).

### Preview deployments

A push to any other branch (or a pull request) uploads a new version without touching production.
Its preview URL shows up on the pull request and under the Worker's **Deployments**. Previews use
the same settings as production.

### Settings

The map settings have the same names and defaults as the [`.env` table](#configuration-env),
without `BASE_PATH` (always the root) and `WEB_PORT`. To change one, open the Worker → **Settings →
Variables and Secrets** and add a plain-text variable, e.g. `IMAGERY_MAX_ZOOM` = `12`. It applies
from the next request and stays in place on later deploys. `apps/edge/wrangler.jsonc` sets
`keep_vars` and declares no `vars`, so Git deploys never overwrite it. The same value rules apply
as on the Pi. If a value breaks them, every page and endpoint answers `500` with the variable's
name, and the message appears in the Worker's logs.

Try a setting locally: `pnpm cf:build`, then
`pnpm --filter @santa/edge exec wrangler dev --var IMAGERY_MAX_ZOOM:12`.

### Custom domain (optional)

Worker → **Settings → Domains & Routes → Add → Custom domain**, for a domain on your Cloudflare
account. The app still lives at the domain's root.

### Run it locally

```bash
pnpm cf:dev     # build for the root, then serve on the local Workers runtime: http://localhost:8787/
pnpm cf:check   # build, then a dry-run deploy (no account needed)
E2E_BASE_URL=http://localhost:8787/ pnpm --filter @santa/web exec playwright test smoke.spec.ts http-contract.spec.ts
```

`pnpm cf:deploy` also works from your machine after `pnpm --filter @santa/edge exec wrangler login`.

## Development

### How it works

The journey is computed in the browser from a static route file and the current time. The server
only serves static files, `<BASE_PATH>/api/time`, `/config.json` and `/healthz`. The route is
stored relative to each stop's local midnight on 25 December, so the same file works every year.

| Path                         | What it is                                                                     |
| ---------------------------- | ------------------------------------------------------------------------------ |
| `apps/web`                   | React + MapLibre GL JS app (one map that switches between 2D and the globe)    |
| `packages/santa-core`        | Pure, clock-injected journey logic: position, next stop, gifts, time sync      |
| `packages/route-data`        | The route (340 stops) and its generator (GeoNames, Natural Earth)              |
| `docker/web`, `docker/nginx` | Nginx image and its config template (`docker/nginx/default.conf.template`)     |
| `specs/`                     | Spec, plan and tasks per feature; validation guide in `001-santa-observer-mvp` |

### Setup

Node.js 26 (`.nvmrc`), pnpm 12, Docker with Compose v2. Node 26 has no Corepack:

```bash
npm install -g pnpm@12.26.0
pnpm install --frozen-lockfile
pnpm dev                 # http://localhost:5173/santa/
```

### Commands

| Command                         | What it does                                                                     |
| ------------------------------- | -------------------------------------------------------------------------------- |
| `pnpm verify`                   | Lint, typecheck and unit tests for every package (run before committing)         |
| `pnpm e2e`                      | Playwright against `http://localhost:8080/santa/` (`E2E_BASE_URL` overrides)     |
| `E2E_ALL_BROWSERS=1 pnpm e2e`   | The same in Chromium, Firefox and WebKit                                         |
| `pnpm run audit`                | Fails on critical dependency vulnerabilities (not the same as `pnpm audit`)      |
| `pnpm scan [image]`             | Trivy scan of the image (`santa-observer-web:latest` by default); critical fails |
| `pnpm loadtest`                 | 200 visitors arriving and watching, against the running stack                    |
| `pnpm --filter @santa/web perf` | Browser processor load per second (main thread and map workers), see below       |
| `pnpm format`                   | Prettier over the repository                                                     |

Before the first E2E run:

```bash
pnpm --filter @santa/web exec playwright install --with-deps chromium   # add firefox webkit for all
docker compose up -d --build
```

`E2E_BASE_URL` takes the app URL with prefix and trailing slash. Against a remote host the
browser-location test fails (geolocation needs a secure context).

Git hooks (lefthook): pre-commit runs Prettier and ESLint on staged files; pre-push runs
`pnpm verify` and `pnpm build` (the audit needs network access).

Processor load in the browser: serve a build (for example `BASE_PATH=/ pnpm --filter @santa/web
build`, then `BASE_PATH=/ pnpm --filter @santa/web exec vite preview --port 4173`) and run
`pnpm --filter @santa/web perf` (add `--hz 144` to simulate a 144 Hz monitor, `--url` for another
copy). It prints the median processor time per second of the page and its map workers for fixed
journey moments; options and output: `specs/019-render-cpu-budget/contracts/perf-cli.md`.

Critical paths are test-driven: journey maths, time sync, route validation, preferences and the
main user flows. Full validation scenarios: `specs/001-santa-observer-mvp/quickstart.md`.

### Updating the route

Only needed to refresh the data (capitals, time zones):

```bash
pnpm --filter @santa/route-data generate 2027   # needs unzip; downloads GeoNames into .cache/
pnpm --filter @santa/route-data enrich          # runs at the end of generate; Natural Earth into .cache/
pnpm verify                                     # validates the route
```

Enrichment sets the world population, scales stop gifts to half of it and marks where each leg
crosses land (where gifts drop in flight). Review and commit `packages/route-data/data/route.json`
and `route-meta.json`, then rebuild the image.

The place names ("Flying over" and the map's geography names) come from Natural Earth plus the
hand-written `packages/route-data/data/landmarks.json`:

```bash
pnpm --filter @santa/route-data places   # Natural Earth into .cache/, writes data/places.json
```

It prints the file's gzip size, which must stay under 600 KB.

The landmark photos are picked by hand in `packages/route-data/scripts/photoPicks.json` (one
Wikimedia Commons file per landmark, with its text alternative and crop anchor). The script checks
each file's licence on Commons, accepting only CC0 and public domain that holds worldwide (released
by the author, U.S. federal government works, author dead over 100 years), and refuses anything
else. It writes 640 x 427 WebP files of at most 80 KB into `data/photos/` and their credits into
`data/landmark-photos.json`:

```bash
pnpm --filter @santa/route-data photos            # every landmark
pnpm --filter @santa/route-data photos uluru      # one landmark, keeps the others
```

## Data and licences

- Places: [GeoNames](https://www.geonames.org/) cities1000 and country info, CC BY 4.0.
- Map: [OpenFreeMap](https://openfreemap.org/), © [OpenMapTiles](https://openmaptiles.org/),
  data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors.
- Satellite imagery: Sentinel-2 cloudless by EOX IT Services GmbH, CC BY-NC-SA 4.0.
- Reindeer: CC0 model by Quaternius (stag), see `apps/web/src/map/model/assets/CREDITS.md`; the
  sleigh, Santa, reins and sack are built by the app. Model files must stay within 1 MB
  (`credits.test.ts`).
- Lettering: [Mountains of Christmas](https://fonts.google.com/specimen/Mountains+of+Christmas) by
  Tart Workshop, Apache License 2.0, bundled.
- City lights: NASA Black Marble 2016 (VIIRS) via [NASA GIBS](https://earthdata.nasa.gov/gibs),
  public domain (`apps/web/public/textures/README.md`).
- Land and sea: [Natural Earth](https://www.naturalearthdata.com/) 10m land, public domain (route
  generation only).
- Place names: [Natural Earth](https://www.naturalearthdata.com/) countries, regions, seas, lakes
  and rivers, public domain, bundled in `places.json`. Landmark facts are written for this project.
- Landmark photos: [Wikimedia Commons](https://commons.wikimedia.org/), public domain or CC0
  only, credited on each card and in About (`packages/route-data/data/landmark-photos.json`).
- World population: UN World Population Prospects 2024, medium variant.
- Music: Midvinter by Scott Buckley, Frost Waltz and Frozen Star by Kevin MacLeod, Winter Days by FSM
  Team (CC BY 4.0); Christmas Vibes and Winter by Alex-Productions, Morning Frost by Jonathan Shaw,
  Snowy Winter's Night by Ted Kerr (CC BY 3.0). Trimmed, loudness-matched and re-encoded; sources in
  `apps/web/src/audio/music/CREDITS.md`. It must stay under 32 MB.
- Jingle bells:
  [Soft Jingle Bells 01](https://pixabay.com/sound-effects/film-special-effects-soft-jingle-bells-01-439600/)
  by Dragon Studio, [Pixabay Content License](https://pixabay.com/service/license-summary/), see
  `apps/web/src/audio/assets/CREDITS.md`. The bell clips must stay under 1 MB
  (`apps/web/src/audio/credits.test.ts`).
- Ježíšek's bell: synthesised by `apps/web/scripts/make-little-bell.ts`, CC0 1.0.
- Favicon: hand-drawn Santa hat (`apps/web/public/favicon.svg`); touch icon rendered with
  `node scripts/render-touch-icon.mjs`.
- The About dialog lists the same attributions.
