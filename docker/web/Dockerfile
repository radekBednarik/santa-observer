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
# The site root is for the Cloudflare build only (specs/018): here the root and the prefix would
# share Nginx locations, and other apps on the host keep their own prefixes.
RUN if [ "$BASE_PATH" = "/" ]; then \
      echo "BASE_PATH=/ is for the Cloudflare build only; use a prefix such as /santa" >&2; exit 1; \
    fi \
 && BASE_PATH="$BASE_PATH" pnpm --filter @santa/web build

# ---- runtime: Nginx serves the static build (specs/002-subpath-deployment) ----
# Alpine's own nginx package: maintained by Alpine with prompt security fixes, and without the
# extra modules of the nginx.org image.
FROM alpine:3.24
ARG BASE_PATH=/santa
RUN apk add --no-cache nginx gettext-envsubst \
 # MapLibre's worker is an ES module (.mjs): without a JavaScript type, nosniff blocks it.
 && sed -i -E 's/^([[:space:]]*application\/javascript[[:space:]]+js);/\1 mjs;/' /etc/nginx/mime.types \
 && grep -Eq 'application/javascript[[:space:]]+js mjs;' /etc/nginx/mime.types \
 # The 3D sleigh model (specs/003-santa-3d-sleigh): a real type, so nosniff and gzip apply.
 && (grep -Eq '[[:space:]]glb;' /etc/nginx/mime.types \
     || sed -i -E 's/^}$/    model\/gltf-binary glb;\n}/' /etc/nginx/mime.types) \
 && grep -Eq 'model/gltf-binary[[:space:]]+glb;' /etc/nginx/mime.types \
 && adduser -S -D -H -u 10001 -G nginx santa
# Map settings for config.json and the CSP (satellite imagery: specs/004); values must not contain ", ', \ or $ (checked at start).
ENV TILES_URL="https://tiles.openfreemap.org/planet" \
    GLYPHS_URL="https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf" \
    MAP_ATTRIBUTION="OpenFreeMap © OpenMapTiles Data from OpenStreetMap" \
    MAP_CONNECT_SRC="https://tiles.openfreemap.org https://tiles.maps.eox.at" \
    IMAGERY_URL="https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/default/GoogleMapsCompatible/{z}/{y}/{x}.jpg" \
    IMAGERY_ATTRIBUTION="Sentinel-2 cloudless by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2024)" \
    IMAGERY_MAX_ZOOM="14" \
    NIGHT_LIGHTS_URL="" \
    NIGHT_LIGHTS_ATTRIBUTION="" \
    BASE_PATH="$BASE_PATH"
COPY docker/nginx/nginx.conf /etc/nginx/nginx.conf
COPY docker/nginx/default.conf.template docker/nginx/security-headers.inc.template /etc/nginx/templates/
COPY docker/nginx/entrypoint.sh /usr/local/bin/santa-entrypoint
# The build lives under its URL prefix, so URLs map to files one to one.
COPY --from=build /app/apps/web/dist /srv${BASE_PATH}
USER 10001
EXPOSE 8080
# Graceful shutdown: finish in-flight requests (SIGTERM is Nginx's fast shutdown).
STOPSIGNAL SIGQUIT
ENTRYPOINT ["/usr/local/bin/santa-entrypoint"]
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:8080${BASE_PATH}/healthz" >/dev/null || exit 1
