# Feature Specification: Cloudflare Workers Deployment

**Feature Branch**: `018-cloudflare-workers`

**Created**: 2026-12-11

**Status**: Draft

**Input**: User description: "Technical feature: I want this application to be prepared to be deployed to Cloudflare Pages (or maybe Workers, since they are now recommended). App still needs to be able to function as it is now deployed to personal Raspberry Pi via docker compose. the goal is to be able to deploy this app easily via github integration on cloudflare and also privately on my RP."

**Today (baseline)**: Santa Observer runs only as a Docker Compose stack on the owner's Raspberry
Pi 5. One container serves the built single-page app under a URL prefix (`/santa/` by default) and
also answers three small server endpoints: the trusted server time, the runtime map configuration
(tile, glyph, imagery and night-lights sources plus their attributions, taken from environment
variables) and a health check. The same server adds the security headers (including a Content
Security Policy that lists the allowed map origins) and the caching rules: hashed files are cached
forever, the page and the configuration are revalidated, the time is never cached, and unknown
paths under the prefix fall back to the app's page. The URL prefix must be a non-empty path; the
site root is not allowed.

**Decisions (2026-12-11, from the owner's interview)**:

- **Platform**: Cloudflare **Workers with static assets** (Cloudflare's current recommendation over
  Pages). The built app is served as static assets, and a small Worker answers the server endpoints.
- **URL on Cloudflare**: the app answers at the **site root** (`https://<name>.workers.dev/` or a
  custom domain's root). The URL prefix therefore becomes chosen per deployment target, and the
  root becomes a valid choice. The Pi keeps `/santa/` as its default, unchanged.
- **Constitution**: amend it (MINOR) so that there are **two supported targets**: the Pi with
  Docker Compose stays the primary target with all its container rules; Cloudflare Workers is a
  second supported target that must behave the same for visitors.
- **Deploy flow**: Cloudflare's **Git integration (Workers Builds)**, connected once by the owner in
  the Cloudflare dashboard. A push to `main` deploys production; other branches and pull requests
  get **preview deployments** with their own URLs. No Cloudflare credentials are stored in GitHub.
- **Verification in CI**: unit tests for the Worker's endpoints and headers, a Cloudflare build dry
  run, and a **smoke end-to-end test** run against the app served locally by the Workers runtime
  at the root. The existing Docker, arm64 and full end-to-end jobs stay as they are.
- **Configuration on Cloudflare**: the repository holds the same defaults as the Pi; the owner can
  **override any setting in the Cloudflare dashboard** without a commit, using the same setting
  names as the Compose environment variables.

## Clarifications

### Session 2026-12-11

Resolved by the agent with the recommended option (the owner delegated all post-interview
decisions).

- Q: Which requests should run through the Worker on Cloudflare, given that on the free plan every
  Worker run counts against a daily request limit while plain static files are free? → A: The
  Worker handles the page (and the single-page fallback), the endpoints and the unhashed files;
  hashed assets (`/assets/...`) and data files (`/data/...`) are served directly as static files
  with fixed headers. Their Content Security Policy uses the committed default origins; every page
  and endpoint response uses the deployment's current settings.
- Q: What should the Cloudflare deployment do when a setting is invalid, given that it cannot
  refuse to start like the Pi container does? → A: Every response the Worker produces (page,
  fallback, endpoints and health check) becomes a `500` plain-text error, never cached, that names
  the invalid setting, and the same message is written to the deployment's logs. Hashed assets and
  data files are unaffected.
- Q: Should the root (`/`) also be a valid URL prefix for the Pi image? → A: No. The root is valid
  for the Cloudflare build only; the Pi image build refuses it with a clear message, because the Pi
  shares its host with other apps under their own prefixes. The Pi default stays `/santa`.

### Implementation finding 2026-12-11

- The local Workers runtime showed that a miss under the asset-first paths (`/assets/*`,
  `/data/*`) does not reach the Worker: Cloudflare's asset layer answers `404` itself with the
  `_headers` rule (security headers and the immutable cache rule, empty body). Kept on purpose
  (FR-019 outweighs it): hashed names are content-addressed and a deploy uploads assets before the
  page that names them, so a cached `404` for such a name can never hide a real file. FR-006 and
  FR-007 carry this exception for Cloudflare.
- Review found that the map's web worker script (`.mjs`) must carry the deployment's own Content
  Security Policy: a dedicated worker follows the policy of its own script response, and the
  map's tile and imagery requests run inside it. So the `.mjs` file runs the Worker (one metered
  request per page load); only the other hashed types (`.js`, `.css`, `.glb`, audio, fonts) and
  data files skip it.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Publish the app on Cloudflare from GitHub (Priority: P1)

The owner connects the GitHub repository to Cloudflare once, following the README. From then on,
every merge to `main` builds and publishes the app on Cloudflare without any manual step, and
visitors can watch Santa at the Cloudflare address exactly as they can on the Pi.

**Why this priority**: This is the feature's purpose: an easy, public, always-on deployment that
does not depend on the owner's home network.

**Independent Test**: Build and serve the app with the Cloudflare tooling locally (the same build
the Git integration runs), open the site root and check that the app loads, shows Santa at the
expected position for a fixed injected time, and reads its time and configuration from the
Worker.

**Acceptance Scenarios**:

1. **Given** the repository is connected to Cloudflare as documented, **When** a change is merged
   to `main`, **Then** Cloudflare builds and publishes it, and the production URL serves the new
   version without manual steps.
2. **Given** the app is published on Cloudflare, **When** a visitor opens the site root, **Then**
   the app loads and both the 2D and the 3D view work as on the Pi.
3. **Given** the app is published on Cloudflare, **When** the app asks for the server time, **Then**
   it gets the current server time in the same format as on the Pi, and the answer is never cached.
4. **Given** the app is published on Cloudflare, **When** the app asks for its map configuration,
   **Then** it gets the same settings and format as on the Pi, built from the deployment's
   settings.
5. **Given** a visitor opens a deep link or an unknown path under the site, **When** the page
   loads, **Then** they get the app's page (single-page fallback), while a missing hashed file or
   data file gets a real "not found".
6. **Given** any response from the Cloudflare deployment, **When** a browser receives it, **Then**
   it carries the same security headers as on the Pi, with the Content Security Policy listing the
   deployment's allowed map origins.

---

### User Story 2 - Keep the Raspberry Pi deployment working unchanged (Priority: P1)

The owner keeps running the app privately on the Pi with `docker compose up -d --build`, with the
same `.env`, the same URL (`http://<pi-address>:8080/santa/`) and the same behaviour as before.

**Why this priority**: The Pi is the primary target. Adding Cloudflare must not break or change
it.

**Independent Test**: Build and start the Compose stack from a clean checkout with no `.env`, run
the full existing end-to-end suite against it, and check that every test passes and the URL,
endpoints and headers are unchanged.

**Acceptance Scenarios**:

1. **Given** an existing Pi deployment with its `.env`, **When** the owner pulls this change and runs
   `docker compose up -d --build`, **Then** the app works at the same URL with the same
   configuration, without editing `.env`.
2. **Given** the Compose stack, **When** the full end-to-end suite runs against it, **Then** all
   tests pass as before.
3. **Given** the arm64 image build and the image scan, **When** CI runs them, **Then** they pass as
   before.

---

### User Story 3 - Check a change on a preview URL before it goes live (Priority: P2)

When the owner pushes a branch or opens a pull request, Cloudflare builds it and publishes it on a
separate preview URL, so the change can be tried on real Cloudflare infrastructure before it
reaches production.

**Why this priority**: Useful for safety and convenience, but production deployment works without
it.

**Independent Test**: Push a branch to the connected repository and check that a preview URL
appears and serves that branch's version, while production still serves `main`.

**Acceptance Scenarios**:

1. **Given** the repository is connected with preview deployments on, **When** a non-`main` branch
   is pushed, **Then** Cloudflare publishes it on a preview URL and production is not touched.
2. **Given** a preview deployment, **When** a visitor opens its URL, **Then** the app works there as
   in production.

---

### User Story 4 - Change map settings on Cloudflare without a commit (Priority: P3)

The owner changes a map setting (for example the imagery source and its attribution, and the
allowed origins) for the Cloudflare deployment in the Cloudflare dashboard, and the change takes
effect without editing the repository. Later deployments from Git keep the override.

**Why this priority**: Defaults work out of the box; overrides are a rare need.

**Independent Test**: Serve the app locally with the Workers runtime with one setting overridden
and check that the configuration endpoint and the security policy reflect the override.

**Acceptance Scenarios**:

1. **Given** no overrides, **When** the app reads its configuration on Cloudflare, **Then** it gets
   the same defaults as the Pi.
2. **Given** the owner overrides a setting in the dashboard, **When** a new version is deployed from
   Git, **Then** the override still applies.
3. **Given** an invalid setting (a value that would break the configuration document, or an imagery
   max zoom outside 0 to 22), **When** the configuration is requested, **Then** the deployment does
   not serve a broken or unsafe configuration and the problem is visible to the owner.

---

### Edge Cases

- A request for the URL prefix itself without the trailing slash and for the port's root: on the
  Pi both redirect into `/santa/` as today. On Cloudflare the app is at the root, so no prefix
  redirect is needed.
- A request with an unsupported method (for example `POST`) to the time or configuration endpoint:
  it must not run app logic or return a misleading success.
- The time endpoint must not be cached by Cloudflare's edge or by the browser, so two visitors
  never get a stale server time.
- A missing hashed asset (`/assets/...`) or data file (`/data/...`) must be a real 404, not the
  app's page, so a stale cached page fails visibly instead of loading HTML as script.
- The 3D sleigh model and the map worker files must be served with correct content types so the
  browser's no-sniff rule does not block them.
- An old `.env` on the Pi with a non-root prefix keeps working. Setting the root (`/`) as the Pi's
  prefix makes the image build stop with a clear message (the root is for Cloudflare only).
- A setting overridden in the dashboard with an invalid value: the Worker answers every request it
  handles with a `500` error naming the setting and logs it, instead of serving a broken page or
  configuration; hashed assets and data files are still served.
- The Cloudflare build must not need the Docker tooling, and the Pi build must not need any
  Cloudflare account or credentials.
- Cloudflare's free plan limits (requests per day, file size and file count) must fit the app's
  build output and expected traffic.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The repository MUST contain everything Cloudflare's Git integration needs to build
  and deploy the app to Cloudflare Workers with static assets, with no manual build steps beyond
  the one-time connection in the Cloudflare dashboard.
- **FR-002**: On Cloudflare the app MUST be served at the site root.
- **FR-003**: The Cloudflare deployment MUST answer the server time and the map configuration
  endpoints with the same request paths relative to the app, the same response formats, the same
  content types and the same caching rules as the Pi deployment.
- **FR-004**: The Cloudflare deployment MUST answer a health check at the same path relative to
  the app as the Pi.
- **FR-005**: The Cloudflare deployment MUST send the same security headers as the Pi on every
  response (the page, assets, endpoints and errors). Responses the Worker produces (the page, the
  fallback, the endpoints, unhashed files and the map's web worker script) MUST build the Content
  Security Policy from the deployment's current allowed map origins; the other hashed assets and
  data files, served directly as static files without running the Worker, MUST carry the policy
  built from the committed defaults.
- **FR-006**: The Cloudflare deployment MUST apply the same caching rules as the Pi: hashed assets
  and data files cached for a year as immutable, the page and the configuration revalidated, the
  time and error responses never cached. Exception on Cloudflare (implementation finding): a missing
  hashed asset or data file is answered by the asset layer with the immutable rule.
- **FR-007**: The Cloudflare deployment MUST serve the app's page for unknown paths that are not
  assets, data files or endpoints, and a real 404 for missing assets and data files (on Cloudflare
  without a body, from the asset layer).
- **FR-008**: The Cloudflare deployment's map settings MUST default to the same values as the Pi
  and MUST use the same setting names as the Compose environment variables; the owner MUST be able
  to override any of them in the Cloudflare dashboard, and the overrides MUST survive later Git
  deployments.
- **FR-009**: The Cloudflare deployment MUST validate its settings with the same rules as the Pi
  (no quote, backslash, dollar or control characters; imagery max zoom an integer from 0 to 22) and
  MUST NOT serve a page or configuration document while a setting breaks these rules: every
  response the Worker produces MUST then be a `500` plain-text error, never cached, naming the
  invalid setting, and the same message MUST be written to the deployment's logs.
- **FR-010**: The URL prefix MUST be chosen per deployment target at build time; the site root
  (`/`) MUST become a valid value for the Cloudflare build; the Pi image build MUST refuse the root
  with a clear message; the Pi's default MUST stay `/santa`.
- **FR-011**: The Pi deployment MUST keep working exactly as before: same Compose command, same
  `.env` settings and defaults, same URL, endpoints, headers, health check, image rules (non-root,
  read-only, arm64) and same full end-to-end suite passing.
- **FR-012**: Non-`main` branches and pull requests MUST be deployable as Cloudflare previews on
  their own URLs without touching production; the repository configuration MUST allow this.
- **FR-013**: CI MUST check the Cloudflare target on every pull request: unit tests for the
  Worker's endpoints, validation and headers; a Cloudflare build dry run; and a smoke end-to-end
  test against the app served at the root by the local Workers runtime (both views load and show
  Santa at the expected position for a fixed injected time). The existing CI jobs MUST stay.
- **FR-014**: No Cloudflare credential, account identifier or secret MUST be committed to the
  repository or required by GitHub CI.
- **FR-015**: The README MUST document both deployments: the Pi (as today) and Cloudflare (one-time
  dashboard connection, build settings, preview deployments, overriding settings, optional custom
  domain, and how to run the Cloudflare build locally).
- **FR-016**: The constitution MUST be amended (MINOR version) to name Cloudflare Workers as a
  second supported deployment target, keeping the Pi and Docker Compose as the primary target and
  scoping the container-only rules to it.
- **FR-017**: The time, configuration and health endpoints on Cloudflare MUST answer only `GET`
  and `HEAD` requests; other methods MUST get an error response without app data.
- **FR-018**: The Cloudflare deployment MUST serve the map worker scripts and the 3D model with
  content types the browser accepts under the no-sniff rule.
- **FR-019**: To stay within the free plan's daily Worker request limit, hashed assets (except the
  map's web worker script, see FR-005) and data files MUST be served directly as static files
  without running the Worker.

### Key Entities

- **Deployment target**: where the app runs: the Pi (Docker Compose, prefix `/santa` by default) or
  Cloudflare Workers (site root). Each target fixes its URL prefix at build time.
- **Runtime map settings**: tile, glyph, imagery and night-lights sources, their attributions, the
  imagery max zoom and the allowed map origins. One set of names and defaults shared by both
  targets; on the Pi they come from the environment, on Cloudflare from the Worker's settings.
- **Server endpoints**: time, configuration and health. One response contract shared by both
  targets.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: After the one-time connection, a merge to `main` reaches the Cloudflare production URL
  with zero manual steps.
- **SC-002**: The owner can connect the repository to Cloudflare by following the README alone, in
  under 15 minutes.
- **SC-003**: 100% of the existing end-to-end tests pass against the Pi stack, unchanged.
- **SC-004**: The smoke end-to-end test passes against the app served by the Workers runtime on
  every pull request.
- **SC-005**: For each of the three endpoints, the Cloudflare and Pi responses have the same status
  code, body format, content type and caching rule (checked by tests).
- **SC-006**: Every response from the Cloudflare deployment carries all four security headers
  (checked by tests).
- **SC-007**: Zero Cloudflare credentials appear in the repository or in GitHub's CI settings.

## Assumptions

- The owner has, or will create, a free Cloudflare account and connects the GitHub repository in
  the Cloudflare dashboard by hand; doing that connection is outside the code change.
- The free Workers plan is enough: the app's traffic is hobby-scale, and the built files fit the
  free plan's static-asset limits. The endpoints are tiny, so they stay far within the free
  request and CPU limits.
- The default Cloudflare address is the `workers.dev` subdomain; a custom domain is optional and
  only documented.
- The Worker's own name defaults to `santa-observer`; the owner can rename it when connecting.
- The Cloudflare server time is the edge's clock, which is accurate enough for the app's trusted
  time (the app already tolerates network delay).
- The local Workers runtime used in CI and for local checks is Cloudflare's official tooling, added
  as a development dependency and meeting the constitution's dependency rules.
- Route data and all other app behaviour are unchanged; this feature only adds a second way to
  serve the same build.
- Night-lights default stays the bundled image on both targets.
