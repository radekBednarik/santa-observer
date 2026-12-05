# Quickstart & Validation Guide: Santa Claus Observer MVP

How to run the MVP and prove it works end to end. Contracts:
[http-api.md](contracts/http-api.md), [santa-core-api.md](contracts/santa-core-api.md),
[route.schema.json](contracts/route.schema.json). Data rules: [data-model.md](data-model.md).

## Prerequisites

- **Development**: Node.js 26 (pinned in `.nvmrc`), pnpm 12 installed with
  `npm install -g pnpm@12.26.0` (Node 26 no longer bundles Corepack), Docker with Compose v2.
- **Production**: Raspberry Pi 5 with a 64-bit OS and Docker with Compose v2.

## 1. Install and verify locally

```bash
npm install -g pnpm@12.26.0
pnpm install --frozen-lockfile
pnpm verify          # turbo: lint + typecheck + test + route validation
pnpm run audit       # pnpm audit --audit-level=critical
```

**Expected**: all tasks green, and the audit reports no critical vulnerabilities.

## 2. Run the dev server

```bash
pnpm dev             # Vite dev server for apps/web (serves /api/time, /config.json)
```

Open the printed URL. Behaviour depends on today's date (see scenarios below).

## 3. Run the production stack

```bash
docker compose up -d --build
docker compose ps                       # web: healthy
curl -s localhost:8080/healthz          # ok
curl -s localhost:8080/api/time         # {"serverTimeMs": ...}
curl -s localhost:8080/config.json
```

On the Pi, the same commands apply. Optionally copy `.env.example` to `.env` to change the
port or the tile source. Check memory with `docker stats --no-stream`: the expected idle usage
is far below 1 GB.

## 4. Validation scenarios

The automated end-to-end suite (`pnpm e2e`) covers scenarios A to F against the running
stack. It fixes the time by mocking `/api/time` and the browser clock, so results are
deterministic.

| # | Setup | Expected outcome | Spec |
|---|-------|------------------|------|
| A | Time = 1 Dec | North Pole, countdown to 24 Dec 10:00 UTC, "Watch preview" offered | US3, FR-017 |
| B | Time = 24 Dec 22:30 UTC | Santa over Europe/Africa time zones, info panel shows next stop, countdown and gift total matching `getJourneyState` | US1, FR-007, FR-013 |
| C | Same as B, toggle 2D → 3D → 2D | Same position, next stop and gift count; follow mode unchanged; switch under 2 s | US2, FR-011, SC-003 |
| D | Time = 26 Dec | Santa home, all stops visited, final gift total | US3, FR-018 |
| E | Time = 1 Dec, start preview at 600x | Full journey plays in under 3 min with the "Preview" label; exits to countdown at the end | US5, FR-023 to FR-025, SC-009 |
| F | Search "Prag", select Prague; then deny geolocation | ETA in local time and distance shown; denial shows a message and search keeps working | US4, FR-026 to FR-028 |

### Manual checks (not automated)

- **Antimeridian**: in preview, watch the first legs near Kiribati/Fiji/Samoa. The path must
  not draw a line across the whole map.
- **No WebGL**: disable hardware acceleration / WebGL in the browser. The app shows a friendly
  message with the info panel still working (FR-015).
- **Wrong device clock**: set the OS clock 5 hours off and reload. The position matches the
  real time (SC-005).
- **Phone**: open on a 360 px wide phone in portrait. There is no horizontal scrolling, and
  3D runs smoothly (SC-004).
- **Frame rate (SC-004)**: in both views, a laptop holds about 60 fps and a mid-range phone at
  least 30 fps (browser performance overlay or devtools FPS meter). The map element's
  `data-quality` attribute shows `low` if the app has switched to lighter rendering.
- **Time to Santa (SC-001)**: on a typical home broadband connection with an empty cache, Santa
  is visible within 3 s of opening the app.
- **Pi resources (SC-006)**: from another machine on the LAN run
  `pnpm loadtest -- --url http://<pi-address>:8080` (arrival burst plus 60 s of watching, budgets
  in research.md R10) while `docker stats` on the Pi stays under 1 GB.

## 5. Regenerate the route (yearly, optional)

```bash
pnpm --filter @santa/route-data generate   # downloads GeoNames cities1000, writes route.json
pnpm --filter @santa/route-data test       # schema + timing invariants (SC-008)
```

Commit the regenerated `route.json` and `route-meta.json`; they are reviewed like code. The route
is relative to local midnight, so the same file works every year.
