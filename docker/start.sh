#!/bin/sh
# The disk of a hosting service belongs to root. Cutroom opens files from everywhere, so it runs as somebody who may do nothing else here.
set -e
mkdir -p "$CUTROOM_DATA"
if [ "$(id -u)" = 0 ]; then
  [ "$(stat -c %U "$CUTROOM_DATA")" = node ] || chown -R node:node "$CUTROOM_DATA"
  exec setpriv --reuid=node --regid=node --init-groups env HOME=/home/node node --import tsx apps/server/src/index.ts
fi
exec node --import tsx apps/server/src/index.ts
