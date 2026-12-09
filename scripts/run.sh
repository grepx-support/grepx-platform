#!/usr/bin/env bash
# Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
# This file is part of the GrepX platform and is proprietary and confidential.
# Unauthorised copying, use, modification or distribution is strictly prohibited.

# Manage ALL services from here (inside a service folder, its own run.sh manages just that one).
#   scripts/run.sh start   [all|name]      scripts/run.sh stop [all|name]      scripts/run.sh restart [all|name]
#   scripts/run.sh status  [name]          UP / DOWN / STALE, counters, last error (heartbeats via Nexus)
#   scripts/run.sh watchdog               restart any service that died (cron: */2 * * * *); keeps away after a deliberate stop
#   scripts/run.sh logs    [name|errors|TRACE_ID]
#   scripts/run.sh trace   TRACE_ID        one request across every service
#   scripts/run.sh monitor [down]          Prometheus + Loki + Grafana -> http://<server>:GRAFANA_PORT (default 3000)
#   scripts/run.sh targets                 refresh Prometheus scrape targets after starting services
#   scripts/run.sh seed | admin EMAIL PASS NAME PHONE | admin-code | test [path] | find WORD | catalog | new ...
#   scripts/run.sh nexus-check            which value formats the running Nexus server accepts
#   scripts/run.sh backup | restore DIR   every service database + Nexus + pictures (git push with BACKUP_GIT_REMOTE)
#   scripts/run.sh prune [DAYS] | prune report   drop answered requests + delivered outbox older than DAYS (30; cron nightly)
#   scripts/run.sh migrate [NAME]         Nexus data migrations (platform/tools/migrations/) - stop the services first
#   scripts/run.sh dbview [start|stop|status|list]  read-only web viewer of Nexus + service databases (ssh tunnel)
#   scripts/run.sh demo [ARGS]            optional demo data of this product (demo/seed.py)
#   scripts/run.sh workspace [pin]        check grepx.workspace.yaml | scripts/run.sh new-product NAME   start a product
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
LOG_COMPONENT=run; . platform/tools/log.sh; . platform/tools/python.sh
VPY="$(venv_python .venv)"
[ -x "$VPY" ] || die "no tooling .venv - run scripts/setup.sh first"
[ -f .venv/.ready ] || die "tooling .venv is incomplete (setup did not finish) - run scripts/setup.sh reset"
exec "$VPY" platform/tools/grepx_tools/manage.py "${@:-status}"
