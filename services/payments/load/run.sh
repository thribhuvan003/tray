#!/usr/bin/env bash
# Usage: load/run.sh [orders]          CRASH=1 kills the service twice and restarts Kafka mid-run.
# Starts from an empty database every time and prints two lines of JSON: the sender's view and
# the check against what was sent. Fails if any payment was lost, wrong or charged twice.
set -euo pipefail
cd "$(dirname "$0")/.."
export ORDERS="${1:-1000}" MSYS_NO_PATHCONV=1
[ -z "${CRASH:-}" ] || [ "$ORDERS" -ge 10000 ] || { echo "CRASH needs at least 10000 orders"; exit 1; }

sql() { docker compose exec -T postgres psql -U postgres -qAt -v ON_ERROR_STOP=1 "$@"; }
now() { date +%s%3N; }

docker compose --profile load down -v --remove-orphans 2>/dev/null
[ -n "${SKIP_BUILD:-}" ] || docker compose build -q payments
docker compose up -d --wait payments 2>/dev/null
sql -v orders="$ORDERS" < load/seed.sql

docker compose run --rm -T k6 > load/k6.tmp 2>/dev/null &
sender=$!

crash() {
  # Wait until this share of the orders is done, then pull the plug.
  while [ "$(sql -c "select count(*) from payments.webhook_event where done_at is not null")" -lt $((ORDERS * $1 / 100)) ]; do
    sleep 0.2
  done
  docker compose kill -s SIGKILL payments 2>/dev/null
  local before start
  before=$(sql -c "select count(*) from payments.webhook_event where done_at is not null")
  start=$(now)
  docker compose start payments 2>/dev/null
  while [ "$(sql -c "select count(*) from payments.webhook_event where done_at is not null")" -le "$before" ]; do
    sleep 0.1
  done
  echo "{\"killed_at_orders\": $before, \"working_again_ms\": $(($(now) - start))}"
}
if [ -n "${CRASH:-}" ]; then
  crash 25
  docker compose restart kafka 2>/dev/null
  crash 60
fi

wait $sender
waited=0
until [ "$(sql -c "select events_waiting + messages_waiting + settlement_difference_paise from payments.audit")" = 0 ]; do
  sleep 0.5
  [ $((++waited)) -lt 240 ] || { echo "still not settled after 2 minutes"; sql -x -c "select * from payments.audit"; exit 1; }
done

cat load/k6.tmp
rm load/k6.tmp
result=$(sql -v orders="$ORDERS" < load/check.sql)
echo "$result"
docker compose --profile load down -v 2>/dev/null

for problem in lost_payments wrong_payments duplicate_charges ledger_difference_paise stall_total_difference_paise; do
  [[ "$result" =~ \"$problem\"\ :\ 0[,}] || "$result" =~ \"$problem\"\ :\ 0\ [,}] ]] || { echo "FAILED: $problem"; exit 1; }
done
