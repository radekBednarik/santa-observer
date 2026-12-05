# Feature Specification: Sub-path Deployment With the App's Own Nginx

**Feature Branch**: `002-subpath-deployment`

**Created**: 2026-12-05

**Status**: Draft

**Input**: User description: "The app is expected to run on RPi 5, where already two different apps are running and are accessible via browser. Every app is orchestrated by its own docker compose and has reverse proxy (Nginx), that sets up the accessible root address to be <IP>/<root> - e.g. <IP>/wizard. This application must have same treatment."

**Clarification (2026-12-05, from the user)**: There is no shared proxy on the Pi. Every app has
its own Nginx in its own Compose project, configured so that ports and URLs do not overlap; no
single proxy routes different URLs to different apps.

**Decision (2026-12-05, from the user)**: Nginx alone serves the app (it replaces the previous
web server); the automatic HTTPS mode is dropped, so the app is served over plain HTTP only.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Visitor opens Santa Observer at its own address prefix (Priority: P1)

A visitor on the home network opens `http://<pi-address>:<port>/santa/` (or `/santa` without the
trailing slash) in a browser. The app's own Nginx answers on that port. Santa Observer
loads exactly as it does today: the map or globe shows Santa, the info panel, notices and "My
location" all work. The other apps on the same Pi, each behind its own proxy on its own port,
keep working, untouched.

**Why this priority**: This is the whole feature. Without it the app does not follow the Pi's
convention for hosted apps.

**Independent Test**: Start the app's Compose project, open `http://<host>:<port>/santa/` in a
browser, and check that the journey is shown with every asset, data file and service request
answered from under `/santa/`.

**Acceptance Scenarios**:

1. **Given** the app is deployed with its own Nginx and prefix `/santa`, **When** a
   visitor opens `http://<pi-address>:<port>/santa/`, **Then** the app loads fully (both views,
   info panel, Santa at the expected position) and no request the page makes leaves the
   `/santa/` prefix on that host and port.
2. **Given** the same deployment, **When** a visitor opens `http://<pi-address>:<port>/santa` (no
   trailing slash), **Then** the browser is sent to `/santa/` on the same host and port and the
   app loads.
3. **Given** the same deployment, **When** a visitor reloads the page, uses the preview link
   with a query string, or opens an unknown page under `/santa/`, **Then** the app loads as it
   does at the site root today.
4. **Given** other apps already use their own ports on the Pi, **When** Santa Observer is
   deployed or restarted, **Then** it publishes only its configured port and the other apps
   keep answering as before.

---

### User Story 2 - Owner configures the prefix and port (Priority: P2)

The Pi owner chooses the prefix (default `/santa`) and the host port in the app's configuration
file, and starts the app with its own Compose project as before. The documentation tells them
how to pick values that do not overlap with the other apps and how to check the result.

**Why this priority**: The owner must be able to fit the app next to apps whose ports and
prefixes they already chose, without editing source code.

**Independent Test**: Set the prefix to another value (for example `/xmas`), rebuild and start
the stack, and confirm the app loads at the new prefix and not at the old one.

**Acceptance Scenarios**:

1. **Given** the owner sets the prefix to `/xmas` in the configuration file, **When** they
   rebuild and start the stack, **Then** the app is served at `/xmas/` and every health check
   still reports healthy.
2. **Given** an invalid prefix (for example `santa`, `/santa/`, `/`, or one with spaces or
   unsafe characters), **When** the owner builds the stack, **Then** the build stops with a
   message that names the setting and shows a valid example.
3. **Given** the owner sets a different host port, **When** they start the stack, **Then** the
   app answers on that port only.

---

### User Story 3 - Opening the bare port leads to the app (Priority: P3)

The owner or a visitor opens `http://<pi-address>:<port>/` without the prefix.

**Why this priority**: Convenience and troubleshooting; the documented address includes the
prefix.

**Independent Test**: Open `http://<host>:<port>/` and confirm the browser is sent to
`/santa/` and the app loads; open `http://<host>:<port>/other` and get "not found".

**Acceptance Scenarios**:

1. **Given** the stack runs, **When** someone opens the port's root, **Then** they are redirected
   to the prefix and the app loads.
2. **Given** the stack runs, **When** the health check runs, **Then** it reports healthy.

---

### Edge Cases

- A request outside the prefix that is not the bare root (for example `/other`) gets a "not
  found" answer rather than the app.
- A request for a missing hashed asset under the prefix still gets a real, uncached "not found"
  answer (not the app page served as a script).
- The prefix in the browser and the server must match; a mismatch must be
  impossible with the documented one-setting configuration.
- Redirects must not name an internal host or port (the container listens on an internal port
  that can differ from the published one).
- The HTTP contract (service endpoints, cache rules, security headers) is unchanged apart from
  living under the prefix.
- The runtime map settings come from environment variables and are inserted into the served
  configuration and the security policy verbatim; values that would break that (quotes,
  backslashes, `$`) are documented as not allowed, as today.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: The app MUST be served under a single configurable path prefix, `/santa` by
  default, covering the page, every static asset, the route data, the time service, the runtime
  configuration and the health endpoint.
- **FR-002**: Every request the page makes to its own server (assets, icons, route data, time,
  configuration) MUST stay under the configured prefix.
- **FR-003**: A request for the prefix without the trailing slash MUST be redirected to the
  prefix with the trailing slash, keeping any query string; the redirect MUST be relative to the
  host and port the visitor used.
- **FR-004**: A request for the root path MUST be redirected to the prefix; any other path outside
  the prefix MUST answer "not found".
- **FR-005**: The prefix MUST be set in one place in the deployment configuration (the same
  configuration file as the other settings) and MUST apply to both the built page and the server.
- **FR-006**: An invalid prefix MUST stop the build with a clear message. A valid prefix starts
  with `/`, has no trailing slash, is not `/` alone, and uses only lowercase letters, digits,
  `-`, `_` and further `/`-separated segments of those.
- **FR-007**: The app's own Compose project MUST serve the app with Nginx as its only web server,
  publishing one configurable host port. No other web server remains in the stack.
- **FR-008**: The container MUST define a health check that uses the prefixed health endpoint.
- **FR-009**: The existing HTTP contract MUST hold under the prefix: the time service returns the
  server time as whole epoch milliseconds without caching; the runtime configuration is rendered
  from environment variables; the same security headers on every response; long-lived caching
  for content-hashed files with real, uncached 404s when missing; app fallback for unknown pages.
  The only change: the `Server` header may say `nginx` (no version), and responses are
  compressed with gzip.
- **FR-010**: Automated end-to-end tests MUST exercise the app through its Nginx at the prefix,
  exactly as deployed on the Pi.
- **FR-011**: The container MUST follow the project's rules (non-root, read-only file system, no
  capabilities, minimal maintained image, scanned for critical CVEs, arm64 build).
- **FR-012**: The automatic HTTPS mode and its settings MUST be removed from the stack and the
  documentation; the documentation MUST say that "Use my location" needs a secure page and that
  city search works everywhere.

### Key Entities

- **Path prefix**: the URL path at which the app is mounted (for example `/santa`). One value per
  deployment, used by the browser page and the server.
- **Host port**: the port the app's Nginx publishes on the Pi (default 8080), chosen not
  to overlap with other apps.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: With the documented setup, 100% of the page's requests to its own server during a
  full load and one view switch are under the prefix (verified by an automated test).
- **SC-002**: The full end-to-end suite passes against the deployed stack at the prefix.
- **SC-003**: The owner can move the app to a different prefix or port by changing one setting
  each, in under 5 minutes, without editing source code.
- **SC-004**: Deploying or restarting Santa Observer changes nothing in the other apps' Compose
  projects, ports or addresses.
- **SC-005**: The stack stays a single container within the 1 GB idle memory budget (under 50 MB
  at idle).

## Assumptions

- Every app on the Pi has its own Nginx in its own Compose project; ports and URLs are chosen by
  the owner so they do not overlap. There is no shared proxy.
- Visitors reach the app at `http://<pi-address>:<WEB_PORT>/santa/`; `WEB_PORT=80` gives
  `http://<pi-address>/santa/` if no other app uses port 80.
- Nginx serves the files under the full original path (no prefix stripping), so the browser's and
  the server's view of URLs are identical.
- Default prefix is `/santa`, chosen to match the short single-word style of `/wizard`.
- The prefix is fixed at build time; the image is built on the Pi with `docker compose up
  --build` (as documented today), so changing it means a rebuild.
- The app has no client-side routes; the only deep links are the page itself with query strings.
- Plain HTTP only, like the other apps on the Pi. Device geolocation in browsers needs a secure
  page, so "Use my location" works with the device position only on the Pi itself (localhost);
  elsewhere visitors search for their city (existing behaviour).
- The old certificate volume of the HTTPS mode is no longer used; the documentation tells the
  owner how to remove it.
