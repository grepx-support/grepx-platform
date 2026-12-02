#!/usr/bin/env bash
# Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
# This file is part of the GrepX platform and is proprietary and confidential.
# Unauthorised copying, use, modification or distribution is strictly prohibited.

# The analytics service on this server - its own process, port and token (Node 22+, no npm dependencies):
#   platform/services/analytics/run.sh setup | start | stop | restart | status | test | deploy | token
# .env: ANALYTICS_PORT (3073), ANALYTICS_HOST (127.0.0.1), ANALYTICS_TOKEN (made by setup); SEAS / SEA_TOKENS /
# CHECK_EVERY_MIN to also check chart alerts. Scripts run in locked-down workers (node --permission).
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; cd "$HERE"
ROOT_LIBS="$(cd "$HERE/../../libs/web-react/src" && pwd)"          # the only other code it reads (Phase Z: no --allow-fs-read=*)
say() { printf '%s %-5s [analytics] %s\n' "$(date '+%F %T')" "$1" "$2"; }
mkdir -p run logs
touch .env
set -a; . ./.env; set +a
export ANALYTICS_PORT="${ANALYTICS_PORT:-3073}" ANALYTICS_HOST="${ANALYTICS_HOST:-127.0.0.1}"
alive() { [ -f run/api.pid ] && kill -0 "$(cat run/api.pid)" 2>/dev/null; }
node_ok() { command -v node >/dev/null && [ "$(node -p 'process.versions.node.split(".")[0]')" -ge 22 ]; }

case "${1:-status}" in
  setup)
    node_ok || { say ERROR "Node 22+ is needed (node --permission)"; exit 1; }
    grep -q '^ANALYTICS_TOKEN=.\+' .env || { echo "ANALYTICS_TOKEN=$(node -p 'require("crypto").randomBytes(32).toString("base64url")')" >> .env; say OK "made ANALYTICS_TOKEN (.env)"; }
    say OK "set up" ;;
  start)
    alive && { say OK "already running (pid $(cat run/api.pid))"; exit 0; }
    nohup node --permission --allow-fs-read="$HERE/src/*" --allow-fs-read="$ROOT_LIBS/*" --allow-worker src/main.js >> logs/api.log 2>&1 &
    echo $! > run/api.pid; sleep 2
    curl -fsS -m 3 "http://$ANALYTICS_HOST:$ANALYTICS_PORT/health" >/dev/null && say OK "answers on $ANALYTICS_HOST:$ANALYTICS_PORT" || { say WARN "not answering - logs/api.log:"; tail -n 20 logs/api.log; } ;;
  stop) alive && kill "$(cat run/api.pid)" 2>/dev/null || true; rm -f run/api.pid; say OK "stopped" ;;
  restart) "$0" stop; "$0" start ;;
  status) alive && say OK "UP (pid $(cat run/api.pid), $ANALYTICS_HOST:$ANALYTICS_PORT)" || say WARN "DOWN" ;;
  test) exec node --test test/*.test.js ;;
  deploy) "$0" setup && "$0" test && "$0" restart && "$0" token ;;
  url) echo "http://$ANALYTICS_HOST:$ANALYTICS_PORT" ;;
  token) say OK "for Ocean Studio's .env (its BFF): ANALYTICS_URL=http://$ANALYTICS_HOST:$ANALYTICS_PORT  ANALYTICS_TOKEN=$ANALYTICS_TOKEN" ;;
  *) echo "usage: $0 setup|start|stop|restart|status|test|deploy|url|token" >&2; exit 2 ;;
esac
