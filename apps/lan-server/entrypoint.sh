#!/bin/sh
# The server reads and writes config.yaml next to its binary, which is outside the volume, so the organizer's changes
# (the admin password, the settings) would be gone with the next container. The volume holds the file instead: the
# shipped one is copied there on the first start only, and /app/config.yaml is a link to it.
set -eu

if [ ! -f /app/data/config.yaml ]; then
  cp /app/config.default.yaml /app/data/config.yaml
fi
ln -sf /app/data/config.yaml /app/config.yaml

exec "$@"
