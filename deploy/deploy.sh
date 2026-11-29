#!/usr/bin/env bash
# Start or update the site on the server: back up, pull the latest main, rebuild, migrate, restart.
# The old version keeps serving while the new one builds; the switch takes a few seconds.
set -euo pipefail
cd "$(dirname "$0")/.."
C="docker compose --env-file deploy/.env -f deploy/docker-compose.yml"

if [[ "${1:-}" != "--no-pull" ]]; then
  echo "== Pulling the latest code"
  git pull --ff-only
fi

if [[ -n "$($C ps -q db 2>/dev/null)" ]]; then
  echo "== Backing up the database first"
  bash deploy/backup.sh
fi

echo "== Building (takes a few minutes)"
$C build web

echo "== Starting the database and applying migrations"
$C up -d db
$C run --rm tools pnpm db:migrate
if ! $C exec -T db psql -U nhl -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='nhl_sandbox'" | grep -q 1; then
  echo "== Creating the sandbox database (fake leagues)"
  $C run --rm tools pnpm sandbox reset || echo "   (Sandbox not filled yet: it needs NHL data. restore.sh fills it after copying the database.)"
fi

echo "== Restarting the site, sandbox, live watcher and public link"
$C up -d --remove-orphans
$C ps
echo "Done. Logs: $C logs -f web   (or live, sandbox, ngrok)"
docker image prune -f >/dev/null
