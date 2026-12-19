#!/usr/bin/env bash
# Zero-downtime rule: during a rolling deploy the OLD app version runs against the NEW schema for a while,
# so migrations must be backward compatible ("expand, then contract in a later release").
# This fails CI on destructive statements unless the migration is explicitly marked as a reviewed contract step.
set -euo pipefail
cd "$(dirname "$0")/.."
status=0
for f in prisma/migrations/*/migration.sql; do
  grep -q -- "-- zero-downtime: reviewed" "$f" && continue
  if grep -inE 'DROP (TABLE|COLUMN)|RENAME (COLUMN|TO)|ALTER COLUMN .* (TYPE|SET NOT NULL)|DROP DEFAULT' "$f" | grep -v -- '--' >/dev/null; then
    echo "✗ $f contains a backward-incompatible change:"
    grep -inE 'DROP (TABLE|COLUMN)|RENAME (COLUMN|TO)|ALTER COLUMN .* (TYPE|SET NOT NULL)|DROP DEFAULT' "$f" | sed 's/^/    /'
    status=1
  fi
done
[ $status -eq 0 ] && echo "✓ all migrations are backward compatible"
exit $status
