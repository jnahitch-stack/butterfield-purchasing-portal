#!/usr/bin/env bash
set -euo pipefail
umask 077

repo=$(git rev-parse --show-toplevel)
scratch=$(mktemp -d "${RUNNER_TEMP:-/tmp}/centurian-connected.XXXXXX")
project='cn05-regression'
result="${RUNNER_TEMP:-/tmp}/centurian-connected-results.txt"
cli="$scratch/supabase-cli"
started=0
cleanup() {
  if [[ "$started" == 1 ]]; then
    (cd "$scratch" && timeout 60 "$cli" stop --no-backup) >"$scratch/stop.log" 2>&1 || true
  fi
  rm -rf -- "$scratch"
}
trap cleanup EXIT
: > "$result"
log() { printf '%s\n' "$*" | tee -a "$result"; }
log "Commit $(git -C "$repo" rev-parse HEAD)"
log 'Supabase CLI 2.90.0'
curl --fail --silent --show-error --location --max-time 90 \
  https://github.com/supabase/cli/releases/download/v2.90.0/supabase_linux_amd64.tar.gz -o "$scratch/cli.tar.gz"
printf '%s  %s\n' '34e264108d0502f922f2a11c4481d512335e8a6b621c8d8c25524eb9f25e9576' "$scratch/cli.tar.gz" | sha256sum --check --status
tar -xzf "$scratch/cli.tar.gz" -C "$scratch" supabase
mv "$scratch/supabase" "$cli"
cd "$scratch"
export SUPABASE_TELEMETRY_DISABLED=1
"$cli" init > "$scratch/init.log" 2>&1
sed -i 's/^project_id = .*/project_id = "cn05-regression"/' supabase/config.toml
# Keep the disposable Auth session valid while Chromium advances only its timer by 25 hours.
sed -i 's/^jwt_expiry = .*/jwt_expiry = 172800/' supabase/config.toml
started=1
if ! timeout 480 "$cli" start -x realtime,imgproxy,postgres-meta,studio,edge-runtime,logflare,vector,supavisor >"$scratch/start.log" 2>&1; then
  log 'BLOCKED: local Supabase failed to start'
  if grep -q 'no space left on device' "$scratch/start.log"; then log 'Docker ran out of space'; fi
  if grep -q 'failed to register layer' "$scratch/start.log"; then log 'Docker could not register an image layer'; fi
  exit 1
fi
"$cli" status -o json >"$scratch/status.json" 2>"$scratch/status.log"
db="supabase_db_$project"
[[ $(docker inspect "$db" --format '{{.State.Running}}') == true ]]
[[ $(docker inspect "$db" --format '{{.Config.Image}}') == *supabase/postgres:* ]]
db_exec() {
  docker exec -i "$db" sh -c 'PGPASSWORD="$POSTGRES_PASSWORD" exec psql -X -h 127.0.0.1 -v ON_ERROR_STOP=1 -U supabase_admin -d postgres "$@"' cn05-db "$@"
}
if ! db_exec -c 'select 1' >"$scratch/db-check.log" 2>&1; then
  log 'BLOCKED: disposable database owner could not authenticate'
  grep -m 1 -E 'FATAL:|ERROR:' "$scratch/db-check.log" | tee -a "$result" || true
  exit 1
fi
export CN05_STATUS="$scratch/status.json" CN05_DB="$db" CN05_REPO="$repo"
cd "$repo"
# Keep the real Supabase Auth/Storage schemas and role objects. Only load the
# application portion of the schema fixture, with normal explicit grants.
{
  printf '%s\n' 'begin;' 'create schema if not exists centurian_internal;' \
    'alter default privileges for role supabase_admin in schema public revoke all on tables from anon, authenticated;' \
    'alter table storage.objects enable row level security;'
  sed -n '/^set check_function_bodies = off;/,$p' tests/fixtures/rev-3.9.10.sql
  printf '%s\n' 'commit;'
} | db_exec >"$scratch/baseline.log" 2>&1 || {
  log 'BLOCKED: application baseline did not apply'
  grep -m 1 -E 'FATAL:|ERROR:' "$scratch/baseline.log" | tee -a "$result" || true
  exit 1
}
for migration in supabase/migrations/*.sql; do
  if ! db_exec <"$migration" >"$scratch/migration.log" 2>&1; then
    log "BLOCKED: migration $(basename "$migration") failed"
    grep -m 1 -E 'FATAL:|ERROR:' "$scratch/migration.log" | tee -a "$result" || true
    exit 1
  fi
done
db_exec -c "notify pgrst, 'reload schema'" >/dev/null
log 'PASS: real local services, application baseline and repository migrations started'
node tests/connected/session-regression.mjs | tee -a "$result"
