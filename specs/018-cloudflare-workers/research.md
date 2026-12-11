# Research: Cloudflare Workers Deployment

Sources: Cloudflare docs read on 2026-12-11 (static-assets/binding, static-assets/headers,
static-assets/routing/worker-script, static-assets/routing/single-page-application,
ci-cd/builds/configuration, ci-cd/builds/build-image, wrangler/configuration,
configuration/environment-variables, platform/limits). Items marked **verify** are not stated
outright in the docs and are checked against `wrangler dev` during implementation (T-tasks
record the result).

## R1. Platform shape: Worker + static assets

- **Decision**: One Worker (`santa-observer`) with the built app as static assets
  (`assets.directory` = the web build output, `assets.binding` = `ASSETS`). The Worker answers
  `/api/time`, `/config.json` and `/healthz` and wraps every other response it handles with the
  security and caching headers.
- **Rationale**: Owner's choice (interview). Workers static assets is Cloudflare's recommended
  successor to Pages; assets are served by Cloudflare without running code.
- **Alternatives**: Pages + Functions (maintenance mode, rejected by owner); a pure `_headers`
  setup with no Worker (cannot serve the time or read dashboard settings).

## R2. Which requests run the Worker (spec FR-019, clarification 1)

- **Decision** (narrowed after review, see the note below): `assets.run_worker_first: ["/*",
  "!/assets/*.js", "!/assets/*.css", "!/assets/*.glb", "!/assets/*.mp3", "!/assets/*.wav",
  "!/assets/*.woff", "!/assets/*.woff2", "!/data/*"]` (the map's web worker `.mjs` runs the
  Worker so that its own CSP carries the deployment's `MAP_CONNECT_SRC`; a new hashed type not in
  the list runs the Worker too, which is correct and costs one request) and
  `assets.not_found_handling: "none"`.
  - Negative patterns win over positive ones, regardless of order (docs, worker-script routing).
  - `/assets/*` and `/data/*` are asset-first: an existing file is served directly without the
    Worker (not billable, not counted); a missing one falls through to the Worker, which returns
    the uncached plain-text 404 with security headers (**verify** the fall-through in
    `wrangler dev`. Fallback if misses do not reach the Worker: `run_worker_first: true`, so
    hashed files also pass through `ASSETS.fetch` and count against the free limit; record it).
  - Every other path runs the Worker first: the endpoints, the page, the SPA fallback and the
    unhashed files (`favicon.svg`, `icons/*`, `textures/*`, `apple-touch-icon.png`).
- **Rationale**: Matches Nginx exactly (`try_files $uri ${BASE_PATH}/index.html`, real 404 for
  hashed misses) and keeps the bulk of the bytes and requests (hashed JS, CSS, model, route) off
  the Worker. **Verified 2026-12-11 (`wrangler dev`)**: hashed misses do *not* fall through; the
  asset layer answers `404` with the `_headers` rule. Accepted rather than taking the fallback
  (spec "Implementation finding"). The array form of `run_worker_first` disables the automatic navigation-request
  asset preference (docs), so pages always get the Worker's headers.
- **Alternatives**: `not_found_handling: "single-page-application"`: would answer a missing
  `/assets/x.js` with `index.html` and 200 (breaks FR-007). `run_worker_first: true`: every
  hashed file costs a Worker request against the free 100,000/day limit.

## R3. Headers on files that skip the Worker

- **Decision**: The Cloudflare build writes a `_headers` file into the assets directory with two
  rules, `/assets/*` and `/data/*`, each setting the four security headers (CSP from the
  committed default origins) and `Cache-Control: public, max-age=31536000, immutable`. The
  Worker sets headers itself on everything it returns (the docs: `_headers` does not apply to
  Worker-generated responses).
- **Rationale**: Clarification 1; `_headers` is the documented way to add headers to assets
  served without the Worker. Generating it from the shared defaults module keeps one source of
  truth.
- **Alternatives**: committing `apps/web/public/_headers`: Vite would copy it into the Pi image
  too, where Nginx would serve it as a file; and it could not share the defaults module.

## R4. Where the Worker lives

- **Decision**: A new workspace app `apps/edge` (`@santa/edge`): `src/` (Worker), unit tests,
  `wrangler.jsonc`, `scripts/write-headers.ts`. Its assets directory is `../web/dist`.
- **Rationale**: The constitution puts deployables in `apps/*`. Keeping the Worker out of
  `apps/web` keeps the browser bundle, its tsconfig (DOM) and Vite untouched.
- **Alternatives**: Worker inside `apps/web`; `wrangler.jsonc` at the repo root. Both mix
  targets.

## R5. Runtime settings and dashboard overrides (FR-008)

- **Decision**: No `vars` block in `wrangler.jsonc`; `keep_vars: true`. The Worker reads each
  setting from its env by the Compose name (`TILES_URL`, ..., `MAP_CONNECT_SRC`) and falls back
  to the shared default when the variable is absent. An empty string is a real value (as in
  Compose, where `NIGHT_LIGHTS_URL=` means "bundled").
- **Rationale**: With `vars` in the config, `wrangler deploy` makes the file the source of truth
  and replaces dashboard values; `keep_vars: true` with no declared vars leaves dashboard values
  alone on every Git deploy.
- **Alternatives**: declaring the defaults as `vars` (overrides lost on deploy, or ambiguous
  precedence with `keep_vars`).

## R6. One source of defaults

- **Decision**: Move the runtime-config defaults (today `DEFAULT_CONFIG` in
  `apps/web/vite.config.ts`) plus the default `MAP_CONNECT_SRC` into `@santa/core`
  (`src/deploy/runtimeDefaults.ts`), keyed by the env variable names. `vite.config.ts`, the
  Worker and `write-headers.ts` import it. A unit test in `apps/edge` parses `compose.yaml` and
  `docker/web/Dockerfile` and checks their defaults equal the module's (drift guard), since the
  Pi files cannot import TypeScript.
- **Rationale**: Today three places hold the same strings by convention; a fourth would drift.
- **Alternatives**: a separate `packages/deploy-config` (one tiny file does not earn a package,
  Principle VI).

## R7. Settings validation on the Worker (FR-009, clarification 2)

- **Decision**: A pure `validateSettings(env)` mirroring `docker/nginx/entrypoint.sh`: every value
  free of `"`, `'`, `\`, `$` and control characters; `IMAGERY_MAX_ZOOM` matches `0`-`22`
  (integer, no sign or leading zero beyond the entrypoint's pattern);
  `MAP_CONNECT_SRC` additionally must not contain `;` or `,` (a CSP directive break; on the Pi,
  Nginx quoting covers the other characters). On failure the Worker answers every request it
  handles with `500 text/plain`, `Cache-Control: no-store`, security headers (CSP with the
  default origins), body naming the variable, and `console.error`s the same message
  (observability logs on). The imagery-origin-not-in-connect-src case stays a warning
  (`console.warn`) as on the Pi.
- **Rationale**: Same rules on both targets; a Worker cannot refuse to start.

## R8. URL prefix per target (FR-010, clarification 3)

- **Decision**: `resolveBasePath` accepts `/` (returns `/`). The Dockerfile build stage refuses
  `BASE_PATH=/` with a clear message before building; `entrypoint.sh` refuses it too (defence
  for a hand-built image). The Cloudflare build sets `BASE_PATH=/`.
- **Rationale**: The client already uses `import.meta.env.BASE_URL`-relative URLs; Vite with base
  `/` emits root-absolute paths. The Nginx template's prefix and root locations would collide at
  `/`.

## R9. Build and deploy commands (Workers Builds)

- **Decision**: Root scripts: `cf:build` (`BASE_PATH=/ pnpm --filter @santa/web build`, then
  `pnpm --filter @santa/edge write-headers`), `cf:deploy` (`pnpm cf:build && pnpm --filter
  @santa/edge exec wrangler deploy`), `cf:preview` (`... wrangler versions upload`), `cf:dev`
  (`cf:build` then `wrangler dev`), `cf:check` (`cf:build` then `wrangler deploy --dry-run
  --outdir`). Dashboard settings documented in the README: root directory `apps/edge` (where `wrangler.jsonc` lives; `cf:deploy`/`cf:preview` forward to the root scripts, so `/` also works),
  build command empty, deploy command `pnpm cf:deploy`, non-production branch deploy command
  `pnpm cf:preview`, builds for non-production branches on, `preview_urls: true` in the config.
  `NODE_VERSION=26` build variable documented as a fallback in case `.nvmrc` detection does not
  install Node 26 (the image preinstalls 22 and 24). pnpm comes from the root `packageManager`
  field via Corepack.
- **Rationale**: Building inside the deploy command keeps one command per branch type and
  avoids Turbo's strict env mode (undeclared `BASE_PATH` would not reach a Turbo task). Builds
  installs dependencies automatically.
- **Alternatives**: Wrangler `build.command` in the config (Builds would build twice);
  GitHub Actions deploy (rejected by owner: needs a token in GitHub).

## R10. Wrangler dependency (Principle IV)

- **Decision**: `wrangler` (Cloudflare, MIT/Apache-2.0, released weekly) as a dev dependency of
  `@santa/edge`, pinned to a version older than the repo's pnpm `minimumReleaseAge`. Its native
  helpers (`workerd`, `esbuild`, `sharp` if pulled) may need `allowBuilds` entries in
  `pnpm-workspace.yaml`; add only those the install asks for. No `@cloudflare/workers-types`:
  the Worker uses only standard Fetch API types plus a hand-written `Env` with
  `ASSETS: { fetch(request: Request): Promise<Response> }`.
- **Rationale**: Wrangler is the only official way to build and run Workers locally; the Worker's
  surface is tiny.

## R11. Tests

- **Decision**:
  - Unit (Vitest, Node): `apps/edge` tests call the Worker's `fetch(request, env)` with a fake
    `ASSETS` and check every contract row (status, body, content type, cache, security headers,
    methods, invalid settings, SPA fallback, hashed 404). `write-headers` output checked too.
    Drift test for compose/Dockerfile defaults. `resolveBasePath('/')` test in `apps/web`.
  - e2e: the existing `http-contract.spec.ts` and `smoke.spec.ts` run against
    `wrangler dev` at `http://localhost:8787/` (`E2E_BASE_URL`). The prefix-redirect test skips
    when the base is the root; the `Server` header check also accepts `cloudflare`.
  - CI: new job `edge` (after `verify`): install, `pnpm cf:check` (dry run), start `wrangler dev`
    in the background, wait for `/healthz`, run the two specs on Chromium.
- **Rationale**: Owner's choice (unit + dry run + smoke e2e). The Worker logic is an HTTP
  contract (Principle III: TDD).

## R12. Content types (FR-018)

- **Decision**: Rely on Wrangler's extension-based types for `.mjs` and `.glb` (**verify** in
  `wrangler dev` that `.mjs` is a JavaScript type and `.glb` is `model/gltf-binary`; the
  contract e2e already checks the worker `.mjs`). If either is wrong, add a `Content-Type` line
  for it in the generated `_headers` rule (asset-first files never pass the Worker).
