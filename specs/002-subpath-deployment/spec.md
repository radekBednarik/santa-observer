# Feature Specification: Sub-path Deployment Behind a Shared Reverse Proxy

**Feature Branch**: `002-subpath-deployment`

**Created**: 2026-12-05

**Status**: Draft

**Input**: User description: "The app is expected to run on RPi 5, where already two different apps are running and are accessible via browser. Every app is orchestrated by its own docker compose and has reverse proxy (Nginx), that sets up the accessible root address to be <IP>/<root> - e.g. <IP>/wizard. This application must have same treatment."

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Visitor opens Santa Observer at its own address prefix (Priority: P1)

A visitor on the home network types `http://<pi-address>/santa/` (or `/santa` without the
trailing slash) in a browser. Santa Observer loads exactly as it does today: the map or globe
shows Santa, the info panel, notices and "My location" all work. The other apps on the same Pi
(for example `http://<pi-address>/wizard/`) keep working, untouched.

**Why this priority**: This is the whole feature. Without it the app cannot live on the shared
Pi next to the existing apps.

**Independent Test**: Start the stack behind a reverse proxy that forwards `/santa/` to it, open
`http://<host>/santa/` in a browser, and check that the journey is shown with every asset, data
file and service request answered from under `/santa/`.

**Acceptance Scenarios**:

1. **Given** the app is deployed behind the reverse proxy at `/santa`, **When** a visitor opens
   `http://<pi-address>/santa/`, **Then** the app loads fully (both views, info panel, Santa at
   the expected position) and no request the page makes leaves the `/santa/` prefix on that
   host.
2. **Given** the same deployment, **When** a visitor opens `http://<pi-address>/santa` (no
   trailing slash), **Then** the browser is sent to `http://<pi-address>/santa/` and the app
   loads.
3. **Given** the same deployment, **When** a visitor reloads the page, uses the preview link
   with a query string, or opens an unknown page under `/santa/`, **Then** the app loads as it
   does at the site root today.
4. **Given** another app is served at `/wizard/` by the same reverse proxy, **When** Santa
   Observer is deployed or restarted, **Then** `/wizard/` keeps answering as before.

---

### User Story 2 - Owner configures the prefix and wires it into the existing proxy (Priority: P2)

The Pi owner chooses the prefix (default `/santa`) in the app's configuration file, starts the
app with its own Compose project as before, and adds a ready-made location block to the shared
reverse proxy. The documentation tells them exactly what to add and how to check it.

**Why this priority**: The owner must be able to fit the app next to apps whose prefixes they
already chose, without editing source code.

**Independent Test**: Set the prefix to another value (for example `/xmas`), rebuild and start
the stack, add the documented proxy block with the same prefix, and confirm the app loads at the
new prefix and not at the old one.

**Acceptance Scenarios**:

1. **Given** the owner sets the prefix to `/xmas` in the configuration file, **When** they
   rebuild and start the stack, **Then** the app is served at `/xmas/` and its health check
   still reports healthy.
2. **Given** an invalid prefix (for example `santa`, `/santa/`, `/`, or one with spaces or
   unsafe characters), **When** the owner builds the stack, **Then** the build stops with a
   message that names the setting and shows a valid example.
3. **Given** the documented proxy block, **When** the owner adds it to the shared reverse proxy
   and reloads the proxy, **Then** the app is reachable at `http://<pi-address>/<prefix>/`.

---

### User Story 3 - Direct access to the container port still works for checks (Priority: P3)

The owner (or CI) opens the app straight on its container port, for example
`http://<pi-address>:8080/`, to check it without the proxy.

**Why this priority**: Useful for troubleshooting and for automated checks, but visitors use the
proxy address.

**Independent Test**: Open `http://<host>:8080/` and confirm the browser is sent to
`http://<host>:8080/santa/` and the app loads.

**Acceptance Scenarios**:

1. **Given** the stack runs, **When** the owner opens the container port root, **Then** they are
   redirected to the prefix and the app loads.
2. **Given** the stack runs, **When** the container health check runs, **Then** it reports
   healthy without going through the proxy.

---

### Edge Cases

- A request outside the prefix that is not the bare root (for example `/other` on the container
  port) gets a "not found" answer rather than the app, so the app never claims paths that belong
  to other apps.
- A request for a missing hashed asset under the prefix still gets a real, uncached "not found"
  answer (not the app page served as a script).
- The prefix in the browser and the prefix the server answers on must match; a mismatch must be
  impossible with the documented one-setting configuration.
- The redirect from `/santa` to `/santa/` and from the container root to the prefix must keep
  working behind the proxy, so it must not name the container's own host or port.
- The HTTP contract (service endpoints, cache rules, security headers) is unchanged apart from
  living under the prefix.
- HTTPS mode of the container (own hostname) keeps working, now also under the prefix.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: The app MUST be served under a single configurable path prefix, `/santa` by
  default, covering the page, every static asset, the route data, the time service, the runtime
  configuration and the health endpoint.
- **FR-002**: Every request the page makes to its own server (assets, icons, route data, time,
  configuration) MUST stay under the configured prefix.
- **FR-003**: A request for the prefix without the trailing slash MUST be redirected to the
  prefix with the trailing slash, keeping any query string; the redirect MUST be relative to the
  host the visitor used.
- **FR-004**: A request for the container's root path MUST be redirected to the prefix; any other
  path outside the prefix MUST answer "not found".
- **FR-005**: The prefix MUST be set in one place in the deployment configuration (the same
  configuration file as the other settings) and MUST apply to both the built page and the
  server.
- **FR-006**: An invalid prefix MUST stop the build with a clear message. A valid prefix starts
  with `/`, has no trailing slash, is not `/` alone, and uses only lowercase letters, digits,
  `-`, `_` and further `/`-separated segments of those.
- **FR-007**: The repository MUST ship a reverse-proxy configuration snippet for the shared
  Nginx that forwards the prefix to the app without rewriting the path, plus documentation for
  adding it, choosing the host port, and verifying the result.
- **FR-008**: The container health check MUST keep working without the proxy.
- **FR-009**: The existing HTTP contract (response bodies, cache rules, security headers, real
  404s for missing hashed files, app fallback for unknown pages) MUST hold under the prefix.
- **FR-010**: Automated end-to-end tests MUST exercise the app through a reverse proxy at the
  prefix, the way it runs on the Pi.

### Key Entities

- **Path prefix**: the URL path at which the app is mounted (for example `/santa`). One value per
  deployment, used by the browser page and by the server.
- **Reverse-proxy location**: the shared Nginx's rule mapping the prefix to this app's host port.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: With the documented setup, 100% of the page's requests to its own server during a
  full load and one view switch are under the prefix (verified by an automated test).
- **SC-002**: The full end-to-end suite passes when run through the reverse proxy at the prefix.
- **SC-003**: The owner can move the app to a different prefix by changing one setting and
  adding one proxy block, in under 5 minutes, without editing source code.
- **SC-004**: Deploying or restarting Santa Observer causes zero changes to the other apps'
  addresses or configuration apart from adding its own proxy block.
- **SC-005**: Page load time and idle memory stay within the existing targets (no new
  long-running service in the app's own stack).

## Assumptions

- The Pi already runs a shared Nginx reverse proxy that serves the other apps at
  `<IP>/<root>` prefixes; the owner adds one location block for this app. Where that Nginx
  runs (host or container) is up to the owner; the snippet targets the app's published host
  port, and the documentation covers both.
- The proxy forwards the full original path (no prefix stripping). This keeps the browser's and
  the server's view of URLs identical and lets the app's own redirects work.
- Default prefix is `/santa`, chosen to match the short single-word style of `/wizard`.
- The prefix is fixed at build time; the image is built on the Pi with `docker compose up
  --build` (as documented today), so changing it means a rebuild.
- The app has no client-side routes; the only deep links are the page itself with query strings.
- TLS for visitors is the shared proxy's concern; the container's own HTTPS mode stays available
  for setups without a shared proxy.
- The app's own Compose project does not need an Nginx of its own on the Pi; an Nginx service is
  added only for automated testing (and as an optional example), not as a new production
  component.
