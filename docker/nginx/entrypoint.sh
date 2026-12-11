#!/bin/sh
# Render the Nginx templates from the environment, then run Nginx in the foreground.
# Only these variables are substituted, so Nginx's own $variables stay as they are.
set -eu

VARS='${BASE_PATH} ${TILES_URL} ${GLYPHS_URL} ${MAP_ATTRIBUTION} ${MAP_CONNECT_SRC} ${IMAGERY_URL} ${IMAGERY_ATTRIBUTION} ${IMAGERY_MAX_ZOOM} ${NIGHT_LIGHTS_URL} ${NIGHT_LIGHTS_ATTRIBUTION}'

# Values are inserted verbatim into the configuration (inside quotes) and into config.json:
# refuse ones that would break either or be read as Nginx variables.
for name in BASE_PATH TILES_URL GLYPHS_URL MAP_ATTRIBUTION MAP_CONNECT_SRC IMAGERY_URL IMAGERY_ATTRIBUTION IMAGERY_MAX_ZOOM NIGHT_LIGHTS_URL NIGHT_LIGHTS_ATTRIBUTION; do
  eval "value=\${$name:-}"
  case "$value" in
    *\"* | *\'* | *\\* | *\$* | *[[:cntrl:]]*)
      echo "santa-observer: $name must not contain \", ', \\, \$ or control characters: $value" >&2
      exit 1
      ;;
  esac
done

# IMAGERY_MAX_ZOOM is inserted into config.json unquoted (a JSON number): only 0-22 is valid.
case "${IMAGERY_MAX_ZOOM:-}" in
  [0-9] | 1[0-9] | 2[0-2]) ;;
  *)
    echo "santa-observer: IMAGERY_MAX_ZOOM must be an integer from 0 to 22: ${IMAGERY_MAX_ZOOM:-}" >&2
    exit 1
    ;;
esac

# An .env from before specs/004 may set MAP_CONNECT_SRC without the imagery host: the CSP would
# then block every satellite tile. Warn (do not fail: the night map still works).
# Hosts are case-insensitive; an empty IMAGERY_URL means the app's built-in default.
if [ -n "${IMAGERY_URL:-}" ]; then
  imagery_origin=$(printf '%s' "$IMAGERY_URL" | tr 'A-Z' 'a-z' | sed -E 's#^(https?://[^/]+).*#\1#')
  connect_src=$(printf '%s' "${MAP_CONNECT_SRC:-}" | tr 'A-Z' 'a-z')
  case " $connect_src " in
    *" $imagery_origin "* | *" $imagery_origin/ "*) ;;
    *) echo "santa-observer: warning: MAP_CONNECT_SRC may not allow $imagery_origin (IMAGERY_URL); satellite imagery would be blocked" >&2 ;;
  esac
fi

# The site root is for the Cloudflare build only (specs/018); the image build refuses it too.
if [ "${BASE_PATH:-}" = "/" ]; then
  echo "santa-observer: BASE_PATH=/ is for the Cloudflare build only; use a prefix such as /santa" >&2
  exit 1
fi

# BASE_PATH is fixed when the image is built (the files live in /srv$BASE_PATH); changing it at run
# time would serve nothing while the health check still passed.
if [ ! -f "/srv$BASE_PATH/index.html" ]; then
  echo "santa-observer: no build for BASE_PATH=$BASE_PATH; set it at build time (docker compose up -d --build)" >&2
  exit 1
fi

mkdir -p /tmp/nginx
for template in /etc/nginx/templates/*.template; do
  envsubst "$VARS" <"$template" >"/tmp/nginx/$(basename "$template" .template)"
done

# -e: the compiled-in error log path is opened before nginx.conf is read (read-only otherwise).
exec nginx -e stderr
