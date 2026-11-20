#!/bin/sh
set -eu

cat > /usr/share/nginx/html/runtime-config.js <<EOF
window.__RUNTIME_CONFIG__ = {
  REACT_APP_API_URL: "${REACT_APP_API_URL:-/api}",
  REACT_APP_GOONG_API_KEY: "${REACT_APP_GOONG_API_KEY:-}",
  REACT_APP_GOONG_API_MAPTILE_KEY: "${REACT_APP_GOONG_API_MAPTILE_KEY:-}",
  REACT_APP_GOONG_ROUTE_VEHICLE: "${REACT_APP_GOONG_ROUTE_VEHICLE:-car}"
};
EOF

exec nginx -g "daemon off;"
