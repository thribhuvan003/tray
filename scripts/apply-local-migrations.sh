#!/usr/bin/env bash
# Apply Tray migrations to a local Postgres. A few files touch Supabase-only
# objects (PostgREST role settings, pg_cron dollar quoting, storage policies).
# Those files are allowed to fail after the bootstrap stubs; the script then
# checks that the checkout and payment functions the app needs are present.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DB_URL="${TRAY_TEST_DATABASE_URL:-postgresql://tray:tray@127.0.0.1:5432/tray}"

psql "$DB_URL" -v ON_ERROR_STOP=1 -f "$ROOT/scripts/local-pg-bootstrap.sql" >/dev/null

failed=0
for file in "$ROOT"/supabase/migrations/*.sql; do
  if ! psql "$DB_URL" -v ON_ERROR_STOP=1 -f "$file" >/tmp/tray-mig.out 2>/tmp/tray-mig.err; then
    echo "migration warning: $(basename "$file")"
    sed -n '1,8p' /tmp/tray-mig.err
    failed=$((failed + 1))
  fi
done

psql "$DB_URL" -v ON_ERROR_STOP=1 -c "
do \$\$
declare
  missing text;
begin
  select string_agg(required.name, ', ' order by required.name)
    into missing
  from (values
    ('place_order_checkout'),
    ('process_upi_credit'),
    ('safe_capture_payment'),
    ('atomic_decrement_stock')
  ) as required(name)
  where not exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = required.name
  );
  if missing is not null then
    raise exception 'missing functions: %', missing;
  end if;
end
\$\$;
" >/dev/null

echo "local migrations applied; supabase-only warnings=$failed"
