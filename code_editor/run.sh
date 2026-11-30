#!/usr/bin/with-contenv bashio
# Hidden entries come from the add-on options as a comma-separated list.
HIDDEN="$(bashio::config 'hidden | join(",")')"
exec /usr/bin/code-editor \
  -root /homeassistant \
  -www /srv/www \
  -listen ":8099" \
  -hidden "${HIDDEN}" \
  -ingress-only
