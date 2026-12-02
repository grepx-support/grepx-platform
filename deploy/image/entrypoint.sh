#!/usr/bin/env bash
# Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
# This file is part of the GrepX platform and is proprietary and confidential.
# Unauthorised copying, use, modification or distribution is strictly prohibited.

# A product container: its data kept in /data (service databases when SQLite, uploads, Nexus, logs, generated secrets),
# its settings from the environment (written over .env.example's keys), databases and tables made, migrations run,
# every service started, then watched - if the site stops answering the container exits and Docker starts it again.
#   APP_PORT        the site's port (the BFF)                 GREPX_DATABASE_URL  postgresql://user:pw@db:5432/{service_db}
#   JOBS=on|off     run the scheduler here (on exactly ONE server per product - off on the others)
#   ADMIN_EMAIL / ADMIN_PASSWORD / ADMIN_PHONE [/ ADMIN_NAME]  create the first admin once
#   JWT_SECRET, SECRET_BOX_KEY, NEXUS_SERVICE_SECRET  the same on every server of a product (made once in /data if unset)
set -euo pipefail
cd "${GREPX_WS:?}"
DATA="${DATA_DIR:-/data}"
say() { printf '%s %-5s [container] %s\n' "$(date '+%F %T')" "$1" "$2"; }
mkdir -p "$DATA/db" "$DATA/logs" "$DATA/nexus"

keep() {   # keep() PATH DIR|FILE - PATH lives in the volume (copied there the first time)
  local path="$1" target="$2"
  if [ -e "$path" ] && [ ! -L "$path" ]; then [ -e "$target" ] || cp -a "$path" "$target"; rm -rf "$path"; fi
  ln -sfn "$target" "$path"
}
keep data "$DATA/db"; keep logs "$DATA/logs"
NEXUS_DB="platform/nexus-server/bin/nexus_data.db"
[ -e "$DATA/nexus/nexus_data.db" ] || [ ! -e "$NEXUS_DB" ] || cp -a "$NEXUS_DB" "$DATA/nexus/nexus_data.db"
ln -sfn "$DATA/nexus/nexus_data.db" "$NEXUS_DB"

# settings: .env.example's keys, each taken from the environment when set; secrets made once and kept in the volume
SECRETS="$DATA/secrets.env"; touch "$SECRETS"; chmod 600 "$SECRETS"
for k in JWT_SECRET SECRET_BOX_KEY NEXUS_SERVICE_SECRET; do
  if [ -z "${!k:-}" ]; then
    grep -q "^$k=" "$SECRETS" || { echo "$k=$(python3 -c 'import secrets; print(secrets.token_hex(32))')" >> "$SECRETS"; say WARN "$k not given - made one in $SECRETS (give it to every server of this product)"; }
    export "$k=$(grep "^$k=" "$SECRETS" | cut -d= -f2-)"
  fi
done
export DBVIEW="${DBVIEW:-off}" SITE_URL="${SITE_URL:-http://localhost:${APP_PORT:-80}}"
python3 - <<'PY'
import os, re
lines, seen = [], set()
for line in open(".env.example", encoding="utf-8"):
    m = re.match(r"^([A-Z][A-Z0-9_]*)=", line)
    if m:
        seen.add(m[1])
        if m[1] in os.environ: line = f"{m[1]}={os.environ[m[1]]}\n"
    lines.append(line)
extra = [k for k in os.environ if k not in seen and re.match(r"^(GREPX_|DATABASE_URL_|S3_|WHATSAPP_|META_|TWILIO_|MSG91_|SMTP_|UPLOAD_|MEDIA_)", k)]
lines += [f"{k}={os.environ[k]}\n" for k in sorted(extra)]
open(".env", "w", encoding="utf-8").writelines(lines)
PY

if [[ "${GREPX_DATABASE_URL:-}" == postgres* ]]; then
  for _ in $(seq 1 60); do pg_isready -q -d "$(echo "$GREPX_DATABASE_URL" | sed 's#/{service_db}#/postgres#; s#/{service}#/postgres#')" && break; say INFO "waiting for the database"; sleep 2; done
fi
say INFO "${GREPX_VERSION:-dev}: databases and tables"; scripts/setup.sh db >/dev/null
for m in platform/tools/migrations/*.yaml; do [ -e "$m" ] && scripts/run.sh migrate "$(basename "$m" .yaml)" >/dev/null || true; done
bash platform/nexus-server/setup.sh >/dev/null

stop() { say INFO "stopping"; scripts/run.sh stop >/dev/null 2>&1 || true; exit 0; }
trap stop TERM INT
scripts/run.sh start >/dev/null
[ "${JOBS:-on}" = off ] && { scripts/run.sh stop scheduler-service >/dev/null 2>&1 || true; say INFO "JOBS=off: scheduled jobs run on another server"; }
if [ "${JOBS:-on}" = on ]; then
  scripts/run.sh seed >/dev/null 2>&1 || say WARN "seed did not finish (it is tried again on the next start)"
  if [ -n "${ADMIN_EMAIL:-}" ] && [ -n "${ADMIN_PASSWORD:-}" ] && [ ! -e "$DATA/.admin-made" ]; then
    scripts/run.sh admin "$ADMIN_EMAIL" "$ADMIN_PASSWORD" "${ADMIN_NAME:-Admin}" "${ADMIN_PHONE:-}" >/dev/null 2>&1 && touch "$DATA/.admin-made" && say OK "admin $ADMIN_EMAIL made"
  fi
fi
say OK "${GREPX_VERSION:-dev} up on :${APP_PORT:-80}"

misses=0
while true; do
  sleep 15 & wait $!
  if curl -fsS -m 5 "http://127.0.0.1:${APP_PORT:-80}/health" >/dev/null 2>&1; then misses=0; else misses=$((misses + 1)); fi
  [ "$misses" -ge 8 ] && { say ERROR "the site has not answered for 2 minutes - restarting the container"; scripts/run.sh stop >/dev/null 2>&1 || true; exit 1; }
done
