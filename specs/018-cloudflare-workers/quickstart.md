# Quickstart: Validate the Cloudflare Workers Target

## Prerequisites

- Node 26 and pnpm (as in the README), `pnpm install` done.
- Docker for the Pi checks. No Cloudflare account is needed for any local check.

## 1. Pi target unchanged (US2)

```sh
docker compose up -d --build --wait
pnpm e2e                                   # full suite, default base http://localhost:8080/santa/
BASE_PATH=/ docker compose build web       # expected: fails, "BASE_PATH=/ is for Cloudflare only"
```

## 2. Worker unit tests (US1, US4)

```sh
pnpm --filter @santa/edge test             # contract rows, validation, headers, drift guard
pnpm --filter @santa/web test basePath     # "/" accepted
```

## 3. Cloudflare build and dry run (FR-001, FR-013)

```sh
pnpm cf:check                              # builds with BASE_PATH=/, writes _headers, wrangler dry run
grep -c '/santa/' apps/web/dist/index.html # expected: 0
```

## 4. Local Workers runtime + smoke e2e (US1)

```sh
pnpm cf:dev                                # http://localhost:8787/
curl -sI http://localhost:8787/api/time    # 200, no-store, CSP
curl -sI http://localhost:8787/assets/missing.js   # 404, no-store (Worker fall-through)
curl -sI http://localhost:8787/some/deep/link      # 200 text/html, no-cache
E2E_BASE_URL=http://localhost:8787/ pnpm --filter @santa/web exec playwright test smoke.spec.ts http-contract.spec.ts
```

## 5. Override a setting (US4)

```sh
pnpm --filter @santa/edge exec wrangler dev --var IMAGERY_MAX_ZOOM:12
curl -s http://localhost:8787/config.json   # imageryMaxZoom 12
pnpm --filter @santa/edge exec wrangler dev --var 'IMAGERY_MAX_ZOOM:99'
curl -si http://localhost:8787/             # 500 naming IMAGERY_MAX_ZOOM
```

## 6. Real deployment (owner, once)

Follow README "Deploy to Cloudflare": connect the repo in Workers Builds, set the deploy
commands, push a branch (preview URL appears), merge to `main` (production updates).
