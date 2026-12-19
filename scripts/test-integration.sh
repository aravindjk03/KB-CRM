#!/usr/bin/env bash
# Runs the integration suite against a real server + a disposable test database.
# Usage: TEST_DATABASE_URL=postgresql://... npm run test:integration
set -euo pipefail
cd "$(dirname "$0")/.."

export DATABASE_URL="${TEST_DATABASE_URL:-postgresql://proppulse:proppulse@localhost:5432/proppulse_test}"
export APP_URL="http://localhost:3100"
export TEST_BASE_URL="$APP_URL"
export AUTH_SECRET="${AUTH_SECRET:-integration-test-auth-secret-integration-test}"
export ENCRYPTION_KEY="${ENCRYPTION_KEY:-integration-test-encryption-key-integration-test}"
export CRON_SECRET="integration-test-cron-secret"
export BILLING_ENABLED=false
# test-only switches: local mock OIDC provider over http, and unsigned Twilio webhooks
export OIDC_ALLOW_HTTP=true TWILIO_SKIP_SIGNATURE=true
# No real providers in tests: AI, Twilio and SMTP stay unconfigured on purpose
export ANTHROPIC_API_KEY="" TWILIO_ACCOUNT_SID="" TWILIO_AUTH_TOKEN="" TWILIO_PHONE_NUMBER="" TWILIO_WHATSAPP_NUMBER="" SMTP_URL=""

echo "▶ migrating test database (non-destructive; every test creates its own isolated agency)"
npx prisma migrate deploy >/dev/null

if [ ! -f .next/BUILD_ID ] || [ "${REBUILD:-0}" = "1" ]; then
  echo "▶ building"
  npx next build >/dev/null
fi

stop_server() { pkill -f "next start -p 3100" 2>/dev/null || true; pkill -f "next-server.*3100" 2>/dev/null || true; fuser -k 3100/tcp 2>/dev/null || true; }
stop_server; sleep 1
echo "▶ starting server on :3100"
npx next start -p 3100 > .test-server.log 2>&1 &
trap stop_server EXIT
for i in $(seq 1 60); do
  curl -sf -o /dev/null "$APP_URL/login" && break
  sleep 1
done

echo "▶ running integration tests"
npx vitest run tests/integration
