# Implementation Plan: Sub-path Deployment With the App's Own Nginx

**Branch**: `002-subpath-deployment` | **Date**: 2026-12-05 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/002-subpath-deployment/spec.md`

## Summary

Serve Santa Observer at `http://<pi-address>:<WEB_PORT>/santa/` like the Pi's other apps, each of
which has its own Nginx in its own Compose project. The prefix is one build argument
(`BASE_PATH`, default `/santa`): Vite builds the SPA with `base: '<prefix>/'`, runtime fetches use
`import.meta.env.BASE_URL`, and Nginx (replacing Caddy, user decision) serves the build from
`/srv<prefix>/`, answers the time, config and health endpoints, redirects `<prefix>` and `/` to
`<prefix>/` and returns 404 elsewhere. The automatic HTTPS mode is removed (user decision).

## Technical Context

**Language/Version**: TypeScript 6 (strict), Node 26; Nginx configuration; Dockerfile

**Primary Dependencies**: Vite 8 (`base`), Alpine 3.24 `nginx` package on `alpine:3.24` (replaces
`caddy:2.11-alpine`). No new npm dependencies.

**Storage**: N/A

**Testing**: Vitest (prefix validation, prefixed requests), Playwright e2e against the composed
stack

**Target Platform**: Raspberry Pi 5 (linux/arm64), Docker Compose; modern browsers

**Project Type**: Web app (static SPA + web server container) in a pnpm/Turborepo monorepo

**Performance Goals**: Unchanged (SC-001/SC-006 of 001); load test still passes

**Constraints**: One source of truth for the prefix; host-relative redirects; single container;
1 GB idle RAM budget; no access logs

**Scale/Scope**: ~15 files touched; one new unit-tested helper; one new e2e spec; Caddyfile removed

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-check after Phase 1 design._

| Principle                         | Status | Notes                                                                                                |
| --------------------------------- | ------ | ---------------------------------------------------------------------------------------------------- |
| I. Deterministic simulation       | Pass   | Simulation untouched; `/api/time` keeps its contract.                                               |
| II. 2D/3D parity                  | Pass   | Both views load assets via the same base; e2e covers a view switch under the prefix.               |
| III. Test-first on critical paths | Pass   | `resolveBasePath` and prefixed requests test-first; e2e on the deployed stack.                     |
| IV. Maintained, secure deps       | Pass   | Official, maintained Nginx image (stable branch); scanned in CI like the Caddy image was.          |
| V. Pi 5, container-first          | Pass   | `docker compose up` only; config via `.env`; non-root, read-only, health check, Alpine base.       |
| VI. Simplicity                    | Pass   | Still one web server container (Nginx swapped for Caddy); no new service.                          |
| Tech constraints                  | Pass   | Constitution: "Static assets are served by a lightweight web server container (e.g. Nginx or Caddy)". |
| Quality gates                     | Pass   | CI e2e on the composed stack; arm64 build and scan unchanged.                                       |

Post-design re-check (after Phase 1): Pass, no violations. Note: dropping the HTTPS mode removes
an 001 deployment option (not a principle); recorded in spec FR-012 as the user's decision.

## Project Structure

### Documentation (this feature)

```text
specs/002-subpath-deployment/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── http-api.md          # delta to 001 HTTP contract
└── tasks.md
```

### Source Code (repository root)

```text
apps/web/
├── basePath.ts, basePath.test.ts   # resolveBasePath()
├── vite.config.ts                  # base from BASE_PATH; dev API under the base
├── vitest.config.ts, vitest.setup.ts  # non-root BASE_URL in unit tests
├── playwright.config.ts            # baseURL includes the prefix
├── src/services/{config,timeSync}.ts, src/map/layers.ts  # requests under BASE_URL
└── e2e/ (*.spec.ts relative; subpath.spec.ts NEW)
docker/
├── web/Dockerfile                  # Nginx runtime stage, /srv<prefix>, .mjs MIME, health check
├── web/Caddyfile                   # REMOVED
└── nginx/
    ├── default.conf.template       # server config (prefix routing, endpoints, caching, 404s)
    └── security-headers.inc.template  # shared add_header block (CSP with MAP_CONNECT_SRC)
compose.yaml                        # build arg BASE_PATH, one port, tmpfs, no caddy volume
.env.example, README.md             # BASE_PATH/WEB_PORT; HTTPS mode removed
scripts/loadtest.mjs                # --url accepts the prefixed app URL
.github/workflows/ci.yml            # unchanged compose usage; e2e at /santa/
specs/001-.../contracts/http-api.md # pointer to the delta
```

**Structure Decision**: Existing monorepo layout; `docker/nginx/` holds the server config.

## Complexity Tracking

No violations.
