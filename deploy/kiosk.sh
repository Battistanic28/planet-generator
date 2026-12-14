#!/bin/sh
# Starts Chromium full screen on the display Pi, pointed at the planet server.
# Usage: deploy/kiosk.sh [url]
# Default URL assumes the server Pi's hostname is "planets". For the static
# site, pass its address with ?kiosk, e.g. https://USERNAME.github.io/planet-generator/?kiosk

URL="${1:-http://planets.local:8080/}"

# Raspberry Pi OS names the browser chromium-browser on some releases and
# chromium on others.
if command -v chromium-browser >/dev/null 2>&1; then BROWSER=chromium-browser; else BROWSER=chromium; fi

# Wait for the page to answer (up to about 2 minutes) so the screen doesn't
# open on an error page after a power cut. Works for the Pi server and the
# static site (e.g. GitHub Pages).
i=0
while [ $i -lt 60 ]; do
  if curl -fsS -o /dev/null "$URL"; then break; fi
  i=$((i + 1)); sleep 2
done

exec "$BROWSER" \
  --kiosk "$URL" \
  --noerrdialogs \
  --disable-infobars \
  --no-first-run \
  --disable-session-crashed-bubble \
  --disable-features=Translate \
  --ignore-gpu-blocklist \
  --check-for-update-interval=31536000 \
  --password-store=basic
