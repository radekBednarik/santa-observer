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

# ---- runtime: Caddy serves the static build ----
FROM caddy:2.11-alpine
ARG BASE_PATH=/santa
RUN addgroup -S -g 10001 app \
 && adduser -S -D -H -u 10001 -G app app \
 && mkdir -p /data /config \
 && chown -R 10001:10001 /data /config
ENV TILES_URL="https://tiles.openfreemap.org/planet" \
    GLYPHS_URL="https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf" \
    MAP_ATTRIBUTION="OpenFreeMap © OpenMapTiles Data from OpenStreetMap" \
    MAP_CONNECT_SRC="https://tiles.openfreemap.org" \
    SITE_ADDRESS=":8080" \
    BASE_PATH="$BASE_PATH"
COPY docker/web/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/apps/web/dist /srv
USER 10001
EXPOSE 8080 8443
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:8080${BASE_PATH}/healthz" >/dev/null || exit 1
