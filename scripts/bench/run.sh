#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
OUT="${BENCH_OUT:-/tmp/tray-bench}"
DB_URL="${TRAY_TEST_DATABASE_URL:-postgresql://tray:tray@127.0.0.1:5432/tray}"
mkdir -p "$OUT"

psql "$DB_URL" -v ON_ERROR_STOP=1 -f "$ROOT/scripts/bench/seed.sql" >/dev/null

run_side() {
  local mode="$1"
  if [[ "$mode" == "before" ]]; then
    psql "$DB_URL" -v ON_ERROR_STOP=1 -f "$ROOT/scripts/bench/indexes.sql" >/dev/null
  else
    psql "$DB_URL" -v ON_ERROR_STOP=1 -f "$ROOT/scripts/bench/restore-indexes.sql" >/dev/null
    redis-cli -n 0 FLUSHDB >/dev/null || true
  fi

  BENCH_MODE="$mode" BENCH_PORT=4055 TRAY_TEST_DATABASE_URL="$DB_URL" \
    node "$ROOT/scripts/bench/server.mjs" >"$OUT/server-$mode.log" 2>&1 &
  local pid=$!
  for _ in $(seq 1 30); do
    if curl -sf "http://127.0.0.1:4055/menu" >/dev/null; then
      break
    fi
    sleep 0.2
  done

  for path in /menu /kitchen /checkout; do
    local name="${path#/}"
    k6 run --quiet \
      --summary-export "$OUT/${mode}-${name}.json" \
      -e BENCH_PATH="$path" \
      -e BENCH_VUS=20 \
      -e BENCH_DURATION=30s \
      "$ROOT/scripts/bench/latency.js" \
      >"$OUT/${mode}-${name}.txt"
  done

  kill "$pid"
  wait "$pid" || true
}

{
  echo "hardware_cpus=$(nproc)"
  echo "load_before=$(cut -d' ' -f1-3 /proc/loadavg)"
  date -u +"started_utc=%Y-%m-%dT%H:%M:%SZ"
} >"$OUT/conditions.txt"

run_side before
run_side after

# Retry storm uses the after server: pooled checkout, indexes present.
BENCH_MODE=after BENCH_PORT=4055 TRAY_TEST_DATABASE_URL="$DB_URL" \
  node "$ROOT/scripts/bench/server.mjs" >"$OUT/server-storm.log" 2>&1 &
storm_pid=$!
for _ in $(seq 1 30); do
  if curl -sf "http://127.0.0.1:4055/menu" >/dev/null; then
    break
  fi
  sleep 0.2
done
storm_key="storm-$(date +%s)"
before_orders=$(psql "$DB_URL" -Atc "select count(*) from public.orders where tenant_id = 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee' and customer_name = 'Bench'")
k6 run --quiet \
  --summary-export "$OUT/retry-storm.json" \
  -e BENCH_VUS=25 \
  -e BENCH_DURATION=15s \
  -e STORM_KEY="$storm_key" \
  "$ROOT/scripts/bench/retry-storm.js" \
  >"$OUT/retry-storm.txt"
kill "$storm_pid"
wait "$storm_pid" || true

after_orders=$(psql "$DB_URL" -Atc "select count(*) from public.orders where tenant_id = 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee' and customer_name = 'Bench'")
{
  echo "storm_key=$storm_key"
  echo "bench_orders_before=$before_orders"
  echo "bench_orders_after=$after_orders"
  echo "new_orders=$((after_orders - before_orders))"
} | tee "$OUT/storm-orders.txt"

echo "wrote $OUT"
