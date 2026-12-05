# Implementation Plan: Sub-path Deployment Behind a Shared Reverse Proxy

**Branch**: `002-subpath-deployment` | **Date**: 2026-12-05 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/002-subpath-deployment/spec.md`

## Summary

Serve Santa Observer under a configurable path prefix (`BASE_PATH`, default `/santa`) so the
Pi's shared Nginx can expose it at `http://<pi-address>/santa/` next to the other apps. The
prefix is one Compose build argument: Vite builds the SPA with `base: '<prefix>/'`, runtime
fetches use `import.meta.env.BASE_URL`, and Caddy mounts the unchanged app handlers under
`handle_path <prefix>/*`, redirects `<prefix>` and `/` to `<prefix>/`, and answers 404 elsewhere.
The repository ships a tested Nginx location template; CI runs the full e2e suite through a
test-only Nginx overlay at the prefix.

## Technical Context

**Language/Version**: TypeScript 6 (strict), Node 26; Caddyfile; Nginx config; Dockerfile

**Primary Dependencies**: Vite 8 (`base`), Caddy 2.11 (`handle_path`, `redir`), Nginx
(`nginxinc/nginx-unprivileged:alpine`, test overlay only). No new npm dependencies.

**Storage**: N/A

**Testing**: Vitest (prefix validation), Playwright e2e against the composed stack behind Nginx

**Target Platform**: Raspberry Pi 5 (linux/arm64), Docker Compose; modern browsers

**Project Type**: Web app (static SPA + Caddy) in a pnpm/Turborepo monorepo

**Performance Goals**: Unchanged (no extra hop inside the app stack; the shared proxy adds one
local hop on the Pi)

**Constraints**: One source of truth for the prefix; host-relative redirects; no new production
service; 1 GB idle RAM budget unchanged

**Scale/Scope**: ~10 files touched; one new unit-tested helper; one new e2e spec

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-check after Phase 1 design._

| Principle                         | Status | Notes                                                                                                   |
| --------------------------------- | ------ | ------------------------------------------------------------------------------------------------------- |
| I. Deterministic simulation       | Pass   | Simulation untouched.                                                                                   |
| II. 2D/3D parity                  | Pass   | Both views load assets via the same base; e2e covers a view switch under the prefix.                   |
| III. Test-first on critical paths | Pass   | `resolveBasePath` written test-first; e2e smoke runs on the deployed stack through the proxy.          |
| IV. Maintained, secure deps       | Pass   | No new npm deps. Test-only Nginx image is official and maintained; not part of the shipped image.      |
| V. Pi 5, container-first          | Pass   | `docker compose up` still the only step; config via `.env`; non-root, health check kept (prefixed).    |
| VI. Simplicity                    | Pass   | No new production service; overlay is test/example only. Build-time prefix chosen as simplest (R1).    |
| Quality gates                     | Pass   | CI e2e job switches to the proxied stack; image build and scan unchanged.                               |

Post-design re-check (after Phase 1): Pass, no violations; Complexity Tracking not needed.

## Project Structure

### Documentation (this feature)

```text
specs/002-subpath-deployment/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── http-api.md          # delta to 001 HTTP contract
│   └── nginx-location.md    # shared-proxy snippet contract
└── tasks.md
```

### Source Code (repository root)

```text
apps/web/
├── basePath.ts              # NEW resolveBasePath() (pure, node-side)
├── basePath.test.ts         # NEW unit tests
├── vite.config.ts           # base from BASE_PATH; dev API under the base
├── vitest.config.ts         # include basePath.test.ts
├── playwright.config.ts     # baseURL includes the prefix
├── src/services/config.ts   # fetch `${BASE_URL}config.json`
├── src/services/timeSync.ts # fetch `${BASE_URL}api/time`
├── src/map/layers.ts        # icon `${BASE_URL}icons/sleigh.svg`
└── e2e/
    ├── *.spec.ts            # relative navigation/requests
    └── subpath.spec.ts      # NEW prefix, redirects, neighbour checks
docker/
├── web/Caddyfile            # prefix routing
├── web/Dockerfile           # ARG/ENV BASE_PATH, prefixed health check
└── nginx/
    ├── santa-observer.locations.template  # NEW snippet for the shared proxy
    └── default.conf.template              # NEW test server + /wizard/ stand-in
compose.yaml                 # build arg BASE_PATH, prefixed health check
compose.proxy.yaml           # NEW test/example overlay: Nginx on 8081
.env.example, README.md      # BASE_PATH and shared-proxy docs
scripts/loadtest.mjs         # --url accepts a prefixed app URL
.github/workflows/ci.yml     # e2e through the proxy overlay
specs/001-.../contracts/http-api.md  # pointer to the prefix delta
```

**Structure Decision**: Existing monorepo layout; the only new directory is `docker/nginx/`.

## Complexity Tracking

No violations.
