#!/bin/sh
# Web app + background worker in ONE container, for hosts without a separate worker (e.g. Render free).
# Multi-container setups use docker-compose.yml instead.
set -e

# Render provides the public address; set APP_URL yourself when you add a custom domain.
if [ -z "$APP_URL" ] && [ -n "$RENDER_EXTERNAL_URL" ]; then export APP_URL="$RENDER_EXTERNAL_URL"; fi
# Two processes share a small database: keep each connection pool small.
case "$DATABASE_URL" in *\?*) ;; *) export DATABASE_URL="$DATABASE_URL?connection_limit=5" ;; esac

# Stops here with a clear message if a required setting is missing, before the database is touched.
node --import tsx scripts/check-env.ts

# Starting the Prisma CLI is the slowest step on a small free instance, so it only runs when a migration is waiting
# (or when this check itself fails, so problems are still reported by Prisma).
if node scripts/migrations-applied.mjs; then echo "[startup] database is up to date"; else npx prisma migrate deploy; fi

NODE_OPTIONS="--max-old-space-size=224" node node_modules/next/dist/bin/next start &
WEB=$!
# The worker waits a little, so that the web app has the processor to itself while a visitor is waiting for the first page.
(sleep 15; NODE_OPTIONS="--max-old-space-size=128" exec node --import tsx scripts/worker.ts) &
WORKER=$!
trap 'kill -TERM $WEB $WORKER 2>/dev/null || true' TERM INT

# If either one dies, stop the other and exit, so the host restarts the container cleanly.
while kill -0 $WEB 2>/dev/null && kill -0 $WORKER 2>/dev/null; do sleep 2 & wait $! || true; done
kill -TERM $WEB $WORKER 2>/dev/null || true
wait $WEB $WORKER 2>/dev/null || true
exit 1
