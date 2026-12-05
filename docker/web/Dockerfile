# syntax=docker/dockerfile:1

# ---- build: compile the SPA ----
# Static output is platform-independent: build natively even when targeting linux/arm64.
FROM --platform=$BUILDPLATFORM node:26-alpine AS build
# Node 26 no longer bundles Corepack; install the pnpm version pinned in package.json.
RUN npm install -g pnpm@12.26.0
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/
COPY packages/santa-core/package.json packages/santa-core/
COPY packages/route-data/package.json packages/route-data/
RUN pnpm install --frozen-lockfile --filter "@santa/web..."
COPY tsconfig.base.json ./
COPY apps/web apps/web
COPY packages packages
# URL prefix the app is served under (specs/002-subpath-deployment). The build validates it and
# stops on an invalid value; the runtime stage reuses the same value, so they cannot disagree.
ARG BASE_PATH=/santa
RUN BASE_PATH="$BASE_PATH" pnpm --filter @santa/web build

# ---- runtime: Nginx serves the static build (specs/002-subpath-deployment) ----
FROM nginxinc/nginx-unprivileged:1.30-alpine
ARG BASE_PATH=/santa
USER root
# MapLibre's worker is an ES module (.mjs): without a JavaScript type, nosniff blocks it.
RUN sed -i -E 's/^([[:space:]]*application\/javascript[[:space:]]+js);/\1 mjs;/' /etc/nginx/mime.types \
 && grep -Eq 'application/javascript[[:space:]]+js mjs;' /etc/nginx/mime.types
# Rendered into /etc/nginx/conf.d at start-up; only these variables are substituted, so Nginx's
# own $variables stay as they are. Map setting values must not contain ", ', \ or $.
ENV TILES_URL="https://tiles.openfreemap.org/planet" \
    GLYPHS_URL="https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf" \
    MAP_ATTRIBUTION="OpenFreeMap © OpenMapTiles Data from OpenStreetMap" \
    MAP_CONNECT_SRC="https://tiles.openfreemap.org" \
    BASE_PATH="$BASE_PATH" \
    NGINX_ENVSUBST_FILTER="^(BASE_PATH|TILES_URL|GLYPHS_URL|MAP_ATTRIBUTION|MAP_CONNECT_SRC)$"
COPY docker/nginx/default.conf.template docker/nginx/security-headers.inc.template /etc/nginx/templates/
# The build lives under its URL prefix, so URLs map to files one to one.
COPY --from=build /app/apps/web/dist /srv${BASE_PATH}
USER 101
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:8080${BASE_PATH}/healthz" >/dev/null || exit 1
