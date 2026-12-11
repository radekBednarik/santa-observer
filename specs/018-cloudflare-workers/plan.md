# Implementation Plan: Cloudflare Workers Deployment

**Branch**: `018-cloudflare-workers` | **Date**: 2026-12-11 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/018-cloudflare-workers/spec.md`

## Summary

Add Cloudflare Workers with static assets as a second deployment target next to the Pi's Docker
Compose stack. A new app `apps/edge` holds a small Worker that reproduces the Nginx contract at the
site root: `/api/time`, `/config.json` and `/healthz`, the security headers (CSP from the
deployment's settings), the caching rules, the SPA fallback and real 404s for missing hashed
files. Hashed assets and route data skip the Worker (asset-first) and get their headers from a
generated `_headers` file. Settings come from Worker variables (dashboard), defaulting to one
shared defaults module that the Pi files are drift-tested against. `BASE_PATH=/` becomes valid
for the Cloudflare build only. Workers Builds deploys `main` and uploads preview versions for other
branches through root `pnpm cf:*` scripts. CI gains an `edge` job (dry run + smoke e2e against
`wrangler dev`). The constitution is amended to 1.2.0 (two supported targets).

## Technical Context

**Language/Version**: TypeScript 6 (strict), Node 26 (repo), Workers runtime (Worker code)

**Primary Dependencies**: existing (Vite, React, MapLibre, three.js); new dev dependency
`wrangler` (Cloudflare's CLI, local runtime `workerd`) in `apps/edge` only

**Storage**: N/A

**Testing**: Vitest (Worker handler with a fake `ASSETS` binding; defaults drift guard;
`resolveBasePath`), Playwright (`smoke.spec.ts` + `http-contract.spec.ts` against `wrangler dev`)

**Target Platform**: Raspberry Pi 5 (Docker Compose, unchanged) and Cloudflare Workers (free plan)

**Project Type**: pnpm/Turborepo monorepo: web SPA + edge Worker + Nginx container

**Performance Goals**: endpoints well under the free plan's 10 ms CPU per request (constant work)

**Constraints**: free plan 100,000 Worker requests/day (hashed files skip the Worker); 20,000
files and 25 MiB per file for static assets; no Cloudflare credentials in the repo or GitHub;
Pi behaviour byte-for-byte unchanged except the new refusal of `BASE_PATH=/`

**Scale/Scope**: hobby traffic; ~1 small Worker module, 1 config file, 1 script, CI job, README

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Status | How |
|-----------|--------|-----|
| I. Deterministic, time-driven | PASS | No simulation change. `/api/time` keeps its contract; the client's clock injection is untouched. |
| II. One journey, two views | PASS | Same build serves both views on both targets; the smoke e2e checks both views on the Workers runtime. |
| III. Test-first critical paths | PASS | API contracts are critical: the Worker handler, settings validation, headers and `resolveBasePath('/')` are TDD'd. The existing deployed-stack e2e stays on Compose; a smoke e2e also runs against the Workers runtime. No timing tests. |
| IV. Reuse, secure deps | PASS | `wrangler` is Cloudflare's maintained official tool (weekly releases, permissive licence), dev-only, pinned by the lockfile and covered by `pnpm audit`. No browser-shipped secrets; no paid keys (free plan). |
| V. Pi, container-first | AMENDED | The rule "the production target is the Pi" becomes "the Pi is the primary target; Cloudflare Workers is a second supported target" (spec FR-016, owner decision). All container rules still bind the Pi image, which is unchanged. Amendment is part of this feature (constitution 1.2.0). |
| VI. Simplicity, browsers | PASS (justified addition) | One new deployable (`apps/edge`): needed because Cloudflare must run code for the time/config endpoints and headers (Complexity Tracking). No new runtime service on the Pi. |

Post-design re-check: PASS. The design keeps one source of defaults (R6), one header builder per
target mirroring the same template, and does not touch the Pi image beyond the `BASE_PATH=/`
guard.

## Project Structure

### Documentation (this feature)

```text
specs/018-cloudflare-workers/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/http-api.md
└── tasks.md
```

### Source Code (repository root)

```text
packages/santa-core/src/deploy/
├── runtimeDefaults.ts        # NEW: env-name-keyed defaults (moved from vite.config.ts) + MAP_CONNECT_SRC
└── runtimeDefaults.test.ts   # NEW
packages/santa-core/src/index.ts   # export the defaults

apps/edge/                    # NEW deployable: the Cloudflare Worker
├── package.json              # @santa/edge: test, lint, typecheck, write-headers; dev dep wrangler
├── tsconfig.json
├── vitest.config.ts
├── wrangler.jsonc            # name, compatibility_date, main, assets (../web/dist, ASSETS,
│                             #   not_found_handling none, run_worker_first), keep_vars,
│                             #   preview_urls, observability
├── src/
│   ├── index.ts              # export default { fetch }
│   ├── settings.ts           # resolve env → settings, validate (entrypoint.sh rules)
│   ├── headers.ts            # security headers from MAP_CONNECT_SRC
│   └── handler.ts            # routing: endpoints, methods, 500 on invalid, SPA fallback, 404s
├── scripts/write-headers.ts  # writes ../web/dist/_headers for /assets/* and /data/*
└── test/
    ├── handler.test.ts
    ├── settings.test.ts
    ├── headers.test.ts
    ├── writeHeaders.test.ts
    └── piDefaults.test.ts    # compose.yaml + Dockerfile defaults == runtimeDefaults

apps/web/
├── basePath.ts / .test.ts    # "/" accepted
├── vite.config.ts            # imports defaults from @santa/core
└── e2e/http-contract.spec.ts # root-aware: skip prefix redirect at "/", accept Server: cloudflare

docker/web/Dockerfile         # refuse BASE_PATH=/ in the build stage
docker/nginx/entrypoint.sh    # refuse BASE_PATH=/
package.json                  # cf:build, cf:check, cf:dev, cf:deploy, cf:preview
pnpm-workspace.yaml           # allowBuilds for wrangler's native deps if required
.github/workflows/ci.yml      # new `edge` job
README.md                     # "Deploy to Cloudflare" section; Pi section unchanged
.specify/memory/constitution.md  # 1.2.0
```

**Structure Decision**: Monorepo layout as-is plus one new deployable `apps/edge`. Shared defaults
go to `@santa/core` (already framework-agnostic and imported by `apps/web`).

## Implementation Notes

- **Handler order** (`handler.ts`): validate settings (cache the result per env object) → if
  invalid, 500 for every request; `/api/time`, `/config.json`, `/healthz` → method check (405) →
  answer; otherwise `ASSETS.fetch(request)`; on `404` for `/assets/*` or `/data/*` → plain 404
  `no-store`; on `404` for any other GET/HEAD → `ASSETS.fetch` of `/` (index.html) with `200`;
  then copy the response, set headers and `Cache-Control` (`no-cache` for files and page,
  `immutable` kept for any hashed file that came through the Worker).
- **`/config.json` body**: `JSON.stringify` of the 8 keys in the Nginx order; `imageryMaxZoom` as a
  number. Same shape the client's `config.ts` validates.
- **Logging**: `console.error` once per isolate for invalid settings; `console.warn` once for the
  imagery-origin warning.
- **Turbo**: `apps/edge` joins `lint`, `typecheck`, `test` through its scripts. `cf:*` scripts call
  pnpm filters directly (not Turbo) so `BASE_PATH` reaches Vite.
- **Docker**: no `.dockerignore` change: the Dockerfile copies only `apps/web` and `packages`,
  and `--frozen-lockfile --filter "@santa/web..."` ignores `@santa/edge`'s lockfile entries.
- **Verify in `wrangler dev`** (research R2, R12): hashed-miss fall-through to the Worker, `.mjs`
  and `.glb` content types, `_headers` applied to asset-first files. Record outcomes in tasks.md.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| New deployable `apps/edge` (Principle VI) | Cloudflare must run code for `/api/time`, runtime config and per-deployment CSP | Static-only `_headers` cannot answer the time or read dashboard settings; putting the Worker in `apps/web` mixes a Workers runtime tsconfig into the browser app |
| Principle V wording (Pi as sole target) | Owner wants a public Cloudflare deployment besides the Pi | Amending the constitution (1.2.0) instead of deviating silently, per Governance |
| Review per phase instead of per task (Development Workflow) | Tasks are 1-3 small edits; a phase is the smallest diff a reviewer can judge meaningfully (same practice as 017) | Per-task reviews of a few lines each multiply agent runs without finding more |
