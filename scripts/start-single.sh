#!/bin/sh
# Web app + background worker in ONE container, for hosts without a separate worker (e.g. Render free).
# Multi-container setups use docker-compose.yml instead.
set -e

# Render provides the public address; set APP_URL yourself when you add a custom domain.
if [ -z "$APP_URL" ] && [ -n "$RENDER_EXTERNAL_URL" ]; then export APP_URL="$RENDER_EXTERNAL_URL"; fi
# Two processes share a small database: keep each connection pool small.
case "$DATABASE_URL" in *\?*) ;; *) export DATABASE_URL="$DATABASE_URL?connection_limit=5" ;; esac

npx prisma migrate deploy

NODE_OPTIONS="--max-old-space-size=128" node --import tsx scripts/worker.ts &
WORKER=$!
NODE_OPTIONS="--max-old-space-size=224" node node_modules/next/dist/bin/next start &
WEB=$!
trap 'kill -TERM $WEB $WORKER 2>/dev/null || true' TERM INT

# If either one dies, stop the other and exit, so the host restarts the container cleanly.
while kill -0 $WEB 2>/dev/null && kill -0 $WORKER 2>/dev/null; do sleep 2 & wait $! || true; done
kill -TERM $WEB $WORKER 2>/dev/null || true
wait $WEB $WORKER 2>/dev/null || true
exit 1
