#!/bin/sh
# Render the Nginx templates from the environment, then run Nginx in the foreground.
# Only these variables are substituted, so Nginx's own $variables stay as they are.
set -eu

VARS='${BASE_PATH} ${TILES_URL} ${GLYPHS_URL} ${MAP_ATTRIBUTION} ${MAP_CONNECT_SRC}'

# Values are inserted verbatim into the configuration (inside quotes) and into config.json:
# refuse ones that would break either or be read as Nginx variables.
for name in BASE_PATH TILES_URL GLYPHS_URL MAP_ATTRIBUTION MAP_CONNECT_SRC; do
  eval "value=\${$name:-}"
  case "$value" in
    *\"* | *\'* | *\\* | *\$* | *[[:cntrl:]]*)
      echo "santa-observer: $name must not contain \", ', \\, \$ or control characters: $value" >&2
      exit 1
      ;;
  esac
done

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
