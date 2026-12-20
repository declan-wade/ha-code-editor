#!/usr/bin/with-contenv bashio
# Hidden entries come from the add-on options as a comma-separated list.
HIDDEN="$(bashio::config 'hidden | join(",")')"
# Optional editor font size in px; 0 means use the built-in default.
FONT_SIZE=0
if bashio::config.has_value 'font_size'; then
  FONT_SIZE="$(bashio::config 'font_size')"
fi
exec /usr/bin/code-editor \
  -root /homeassistant \
  -www /srv/www \
  -listen ":8099" \
  -hidden "${HIDDEN}" \
  -font-size "${FONT_SIZE}" \
  -ingress-only
