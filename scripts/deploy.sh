#!/usr/bin/env bash
# Zero-downtime rolling deploy for the docker-compose setup.
#   1. build the new image while the old one keeps serving
#   2. apply database migrations (must be backward compatible — enforced in CI by check-migrations.sh)
#   3. replace web_a, wait until healthy, then web_b (Caddy routes around the one restarting)
#   4. restart the worker last (it finishes its current job first: 60s grace period)
set -euo pipefail
cd "$(dirname "$0")/.."

wait_healthy() {
  local svc=$1
  for i in $(seq 1 60); do
    status=$(docker inspect -f '{{.State.Health.Status}}' "$(docker compose ps -q "$svc")" 2>/dev/null || echo starting)
    [ "$status" = "healthy" ] && { echo "  ✓ $svc healthy"; return 0; }
    sleep 2
  done
  echo "  ✗ $svc did not become healthy — aborting (the other copy is still serving)"; exit 1
}

echo "▶ building new image"
docker compose build web_a
echo "▶ migrating database"
docker compose run --rm migrate
for svc in web_a web_b; do
  echo "▶ replacing $svc"
  docker compose up -d --no-deps --force-recreate "$svc"
  wait_healthy "$svc"
done
echo "▶ restarting worker"
docker compose up -d --no-deps --force-recreate worker
echo "✔ deployed with zero downtime"
