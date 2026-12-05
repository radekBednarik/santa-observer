#!/bin/sh
# Render the Nginx templates from the environment, then run Nginx in the foreground.
# Only these variables are substituted, so Nginx's own $variables stay as they are.
set -eu

VARS='${BASE_PATH} ${TILES_URL} ${GLYPHS_URL} ${MAP_ATTRIBUTION} ${MAP_CONNECT_SRC}'

# Values are inserted verbatim into the configuration (inside quotes): refuse ones that would
# break it or be read as Nginx variables.
for name in BASE_PATH TILES_URL GLYPHS_URL MAP_ATTRIBUTION MAP_CONNECT_SRC; do
  eval "value=\${$name:-}"
  case "$value" in
    *\"* | *\'* | *\\* | *\$*)
      echo "santa-observer: $name must not contain \", ', \\ or \$: $value" >&2
      exit 1
      ;;
  esac
done

mkdir -p /tmp/nginx
for template in /etc/nginx/templates/*.template; do
  envsubst "$VARS" <"$template" >"/tmp/nginx/$(basename "$template" .template)"
done

# -e: the compiled-in error log path is opened before nginx.conf is read (read-only otherwise).
exec nginx -e stderr
