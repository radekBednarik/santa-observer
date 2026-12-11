<!--
Sync Impact Report
- Version: 1.1.0 → 1.2.0 (MINOR: materially expanded guidance)
- Modified principle: V. "Raspberry Pi 5, Container-First Delivery" → "Raspberry Pi 5 First,
  Cloudflare Workers Second": the Pi with Docker Compose stays the primary target; Cloudflare
  Workers (static assets + a small Worker) is a second supported target that must keep the Pi's
  HTTP contract. Container rules apply to the Pi image.
- Modified sections: Technology & Platform Constraints (edge Worker), Development Workflow
  (merge gates add the Workers-runtime check).
- Templates: plan/spec/tasks templates need no change.
- Follow-ups: none. Approved by the project owner on 2026-12-11 (feature 018 interview).
-->

# Santa Observer Constitution

## Core Principles

### I. Deterministic, Time-Driven Simulation

Santa Observer lets a user watch Santa Claus travel around the Earth on Christmas Day and
deliver gifts, live, in a web browser.

- Santa's state (position, heading, current/next stop, gifts delivered) MUST be computed as a
  pure function of `(route dataset, UTC instant)`. No hidden mutable state, no randomness
  without an explicit, seeded input.
- The clock MUST be an injectable dependency. Production uses the real UTC clock; tests,
  demos and "preview outside Christmas" modes MUST be able to supply any instant.
- All time math MUST be done in UTC with explicit time-zone handling for local-midnight
  arrival logic. Edge cases (date line crossing, polar segments, before start / after
  finish, DST-free UTC offsets such as +05:45 and +14:00) MUST be covered by tests.
- Route data MUST be versioned, schema-validated data (not code), loaded at build or start
  time.

**Rationale**: A pure, clock-injected core makes "live" behaviour reproducible, testable on
any day of the year, and identical across clients and views.

### II. One Journey, Two Views (2D/3D Parity)

- The user MUST be able to observe Santa in a 2D map view and in a 3D globe view, and switch
  between them without losing the current context (selected follow mode, time, focus).
- Both views MUST consume the same simulation output through a shared, framework-agnostic
  package. View code MUST NOT re-implement position, route or delivery logic.
- A feature that changes what the user sees about Santa's journey MUST be delivered for both
  views, or the spec MUST explicitly record why one view is out of scope.
- If the 3D view cannot run, the app MUST fall back to the 2D view with a visible notice.
  If no map can be rendered at all (e.g. WebGL unavailable), the app MUST show a non-blank
  status view (Santa's journey state, info panel, My location) with a visible notice.

**Rationale**: Parity is a core product promise; a single source of truth prevents the two
views from drifting apart.

### III. Test-First on Critical Paths (NON-NEGOTIABLE)

- Development follows TDD: write a failing test, make it pass, refactor (Red-Green-Refactor).
- TDD is mandatory for critical paths, domain logic and edge cases: the simulation engine,
  route/time calculations, data parsing and validation, API contracts, and view-switching
  state.
- Tests MUST NOT be written for everything. Trivial glue, pure styling, framework wiring and
  third-party library behaviour are excluded unless they carry real risk.
- At least one end-to-end smoke test MUST exercise the deployed stack (both views load and
  show Santa at the expected position for a fixed injected time).
- Tests MUST be deterministic: no reliance on wall-clock time, network or animation timing.

**Rationale**: Effort goes where defects would hurt users. Exhaustive tests on trivial code
slow delivery without reducing risk.

### IV. Reuse Maintained, Secure Dependencies

- Prefer existing frameworks, packages and solutions over custom code wherever one fits
  (maps, globes, geodesy, time zones, UI, testing).
- Every direct dependency MUST be actively maintained: a release or maintainer commit within
  the last 12 months and no "deprecated"/"archived" status at the time of adoption.
- No dependency (direct or transitive) may have a known critical-severity CVE.
  `pnpm audit --audit-level=critical` (or equivalent) MUST pass before merge; container base
  images MUST be scanned with the same threshold.
- Dependencies MUST have licences compatible with self-hosted use and MUST NOT require paid
  API keys or secrets shipped to the browser for core functionality.
- Lockfiles MUST be committed; versions are pinned through the lockfile.

**Rationale**: Reusing proven libraries keeps the codebase small. Maintenance and CVE gates
keep a long-lived home-hosted service safe.

### V. Raspberry Pi 5 First, Cloudflare Workers Second

- The primary production target is a Raspberry Pi 5 (arm64, 64-bit OS). All images MUST build
  and run on `linux/arm64`; `linux/amd64` builds SHOULD also work for development.
- Cloudflare Workers (the built app as static assets plus a small Worker) is a second supported
  target, deployed through Cloudflare's Git integration. It MUST serve the same build and keep
  the Pi's HTTP contract (endpoints, response formats, security headers, caching), except for
  the URL prefix. No Cloudflare credentials may be committed or required by CI, and the Pi
  deployment MUST NOT depend on Cloudflare in any way.
- On the Pi, the whole application MUST be orchestrated with Docker Compose. `docker compose up`
  on a clean Pi MUST be the only step needed to run it (plus a documented `.env` if required).
- Heavy rendering happens in the browser. Server-side services MUST stay lightweight: the
  full stack MUST run within 1 GB RAM at idle on the Pi.
- The Pi's containers MUST run as non-root, define health checks and use minimal base images
  (e.g. Alpine or distroless variants).
- Configuration MUST come from environment variables. Secrets MUST NOT be baked into images
  or committed.

**Rationale**: The Pi is resource-constrained and maintained by hand. Containers make the
deployment reproducible and easy to recover. A free edge deployment gives a public,
always-on copy without exposing the home network.

### VI. Simplicity and Modern-Browser Focus

- Target the latest two stable versions of Chrome, Firefox and Safari (desktop and mobile).
  No legacy browser polyfills.
- Start with the simplest design that meets the spec (YAGNI). Any new service, package or
  infrastructure component MUST be justified in the plan's Complexity Tracking section.
- The UI MUST stay responsive while Santa animates: target 60 fps on a recent laptop and at
  least 30 fps on a mid-range phone for both views.

**Rationale**: A focused scope and browser matrix keep a hobby-scale project shippable
before Christmas.

## Technology & Platform Constraints

Baseline stack (changes require a constitution amendment or a justified plan deviation):

- **Language**: TypeScript in strict mode across all packages and apps.
- **Monorepo**: pnpm workspaces orchestrated by Turborepo. Shared logic lives in
  `packages/*`, deployables in `apps/*`.
- **Frontend**: React + Vite single-page app. 2D view: MapLibre GL JS. 3D view: a maintained
  WebGL globe library (e.g. CesiumJS or a three.js-based globe), selected during planning
  against Principle IV.
- **Backend (only if the spec needs it)**: Node.js LTS with a lightweight HTTP framework
  (e.g. Fastify), serving route data and health endpoints. Static assets are served by a
  lightweight web server container (e.g. Nginx or Caddy).
- **Edge (second target)**: a TypeScript Cloudflare Worker in `apps/*` answers the server
  endpoints and headers on Cloudflare; Wrangler builds and runs it locally.
- **Testing**: Vitest for unit and integration tests; Playwright for end-to-end smoke tests.
- **Quality tooling**: ESLint and Prettier (or an equivalent maintained toolchain) enforced in
  CI and pre-commit.
- **Map data**: tile and imagery sources MUST be free for self-hosted, non-commercial use,
  attributed correctly, and swappable through configuration.

## Development Workflow & Quality Gates

- **Per-task loop**: for every task in `tasks.md`:
  1. Write failing tests for the critical behaviour (Principle III), then implement.
  2. Run lint, type-check, tests and the dependency audit locally; all MUST pass.
  3. Run an **independent reviewer sub-agent** on the task's diff. The reviewer receives the
     code and the task context, not the implementer's conclusions.
  4. If the reviewer reports issues, fix them and run a **new** independent review on the fix
     diff.
  5. At most **3 review rounds** per task (the initial review plus up to two re-reviews of
     fix diffs). Issues still open after round 3 MUST be reported to the user and recorded
     as follow-ups instead of looping further.
- **Merge gates**: build, lint, type-check, tests, `pnpm audit --audit-level=critical`, the
  arm64 image build and the Cloudflare Workers check (dry-run build and a smoke end-to-end test
  on the local Workers runtime) MUST pass.
- **Constitution Check**: every `plan.md` MUST pass the Constitution Check gate before Phase 0
  research and again after Phase 1 design. Violations MUST be listed in Complexity Tracking
  with a justification.
- **Commits**: small, focused commits with Conventional Commit messages.

## Governance

- This constitution supersedes other development practices for this repository. Where a spec,
  plan or task conflicts with it, the constitution wins until it is amended.
- **Amendments**: proposed by editing this file via `/speckit-constitution`, with a Sync
  Impact Report describing the change. Amendments take effect once the project owner
  approves them.
- **Versioning** (semantic):
  - MAJOR: removal or backward-incompatible redefinition of a principle or governance rule.
  - MINOR: new principle or section, or materially expanded guidance.
  - PATCH: clarifications, wording and typo fixes with no change in meaning.
- **Compliance review**: `/speckit-plan` (Constitution Check), `/speckit-analyze` and every
  independent task review MUST verify compliance with these principles. Unjustified
  violations block a task from being marked complete.
- Runtime development guidance for agents lives in `CLAUDE.md` once it is created; it MUST
  NOT contradict this constitution.

**Version**: 1.2.0 | **Ratified**: 2026-12-05 | **Last Amended**: 2026-12-11
