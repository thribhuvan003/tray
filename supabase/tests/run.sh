#!/usr/bin/env bash
# Loads every migration into an empty PostgreSQL 17 database and runs the SQL tests.
# Connection comes from the usual PG* variables. Never point it at a real project.
set -euo pipefail
cd "$(dirname "$0")/.."

for file in tests/supabase_stub.sql migrations/*.sql tests/late_payment.sql; do
  echo "$file"
  psql -v ON_ERROR_STOP=1 -q -f "$file"
done
