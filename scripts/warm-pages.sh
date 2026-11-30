#!/usr/bin/env bash
# Opens the pages whose rebuild is slow, like a visitor would, so their cached
# copy never gets old enough for Next to drop it and make a real visitor wait.
# Run from cron every 10 minutes on the server:
#   */10 * * * * bash /path/to/current/scripts/warm-pages.sh

ORIGIN="${WARM_ORIGIN:-http://127.0.0.1:3000}"
# a stale page answers at once and rebuilds behind it, so wait before the next
# one: the rebuilds would run side by side on the indexer otherwise
PAUSE_S="${WARM_PAUSE_S:-20}"
PAGES=(/ /defi /defi/stellar-dex /defi/stellar-amm /defi/aquarius-stellar /defi/soroswap)

# a run still going when the next one starts is left alone
exec 9>"${TMPDIR:-/tmp}/warm-pages.lock"
flock -n 9 || exit 0

for page in "${PAGES[@]}"; do
  status=$(curl -s -o /dev/null -m 60 -A "warm-pages" -w "%{http_code} %{time_total}s" "$ORIGIN$page")
  case "$status" in
    200*) ;;
    *) echo "$(date -u +%FT%TZ) warm $page: $status" >&2 ;;
  esac
  sleep "$PAUSE_S"
done
