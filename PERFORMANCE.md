# Uptime & performance

## How PropPulse stays up during updates and failures

| Layer | What it does |
|---|---|
| **Two app copies (`web_a`, `web_b`)** behind **Caddy** | Caddy load-balances, health-checks every 5 s via `/api/ready` and **retries a request on the other copy** if one is restarting or crashed. It also gives automatic HTTPS. |
| **Rolling deploy (`scripts/deploy.sh`)** | Builds the new version while the old one serves traffic, migrates the DB, then replaces one copy at a time, waiting for it to report healthy before touching the next. |
| **Backward-compatible migrations** | During a rolling deploy the old version briefly runs on the new schema. `scripts/check-migrations.sh` (run in CI) blocks drops, renames, type changes and NOT NULL additions unless they are deliberately reviewed ("expand now, contract in a later release"). |
| **Background worker** | Calls, messages, AI, nightly model training and retention run in a separate `worker` container, so heavy work never slows the screens. Jobs are durable in Postgres and retried with backoff; a 60 s grace period lets a job finish during restarts. |
| **Health endpoints** | `/api/health` = process alive (no DB). `/api/ready` = can serve traffic (DB reachable). Point an uptime monitor (UptimeRobot, Better Stack) at `/api/ready`. |
| **Daily backups** | The `backup` container writes a compressed `pg_dump` every day and keeps 14 days in `./backups`. Copy them off the server (S3/B2) for disaster recovery. |
| **Connection pooling** | Each app copy uses at most 10 DB connections (`connection_limit=10`); Postgres allows 100. |
| **Fast pages** | Leads list is paginated (100 per page); per-agency ML models are cached in memory; heavy aggregates use indexed queries (`Lead(organizationId, createdAt/score)` and others). |

## Measured results (19 Dec 2026, 4-core container, single app copy, Postgres on the same machine)

Load test: 20 concurrent users per endpoint for 8 s each (`autocannon`), **0 errors**.

| Endpoint | Requests/s | p50 | p97.5 | p99 |
|---|---|---|---|---|
| `/api/health` (liveness) | 1,319 | 14 ms | 22 ms | 25 ms |
| `/api/ready` (DB check) | 1,897 | 9 ms | 15 ms | 18 ms |
| Public listings page | 221 | 85 ms | 124 ms | 203 ms |
| Leads API (signed in) | 817 | 23 ms | 33 ms | 36 ms |
| Dashboard page (signed in) | 124 | 153 ms | 255 ms | 266 ms |

A typical agency (20–50 staff) generates a few requests per second, so one copy has more than 20× headroom; two copies double it.

## Zero-downtime drill

Two copies behind Caddy with the production `deploy/Caddyfile`, constant traffic for 40 s (10 concurrent users). Each copy was **killed and restarted** in turn while the traffic ran:

```
requests: 18,040   failed: 0   non-2xx: 0   timeouts: 0   p99: 104 ms   max: 4.8 s
```

Requests in flight at the moment a copy died were transparently retried on the other copy (that is the 4.8 s maximum); none failed.

## Runbook

- **Deploy an update:** `git pull && ./scripts/deploy.sh`.
- **Roll back:** `git checkout <previous tag> && ./scripts/deploy.sh` (works because migrations are backward compatible).
- **Restore a backup:** `gunzip -c backups/proppulse-YYYY-MM-DD.sql.gz | docker compose exec -T db psql -U proppulse proppulse`.
- **Scale up:** add `web_c` to `docker-compose.yml` and to the `reverse_proxy` line in `deploy/Caddyfile`, or move Postgres to a managed service (Neon, RDS, Cloud SQL) and run more app copies.
