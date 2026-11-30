#!/usr/bin/env bash
# Replaces the live database with a backup (a pg_dump -Fc file), for example the one copied from the Mac.
# Stops the site and watcher while it runs, then starts them again.
set -euo pipefail
cd "$(dirname "$0")/.."
file=${1:?usage: bash deploy/restore.sh <backup.dump>}
C="docker compose --env-file deploy/.env -f deploy/docker-compose.yml"
read -r -p "This replaces the server's database with $file. Type yes to continue: " ok
[[ "$ok" == "yes" ]] || exit 1
[[ -n "$($C ps -q db)" ]] && bash deploy/backup.sh || true
$C stop web sandbox live || true
$C up -d db
$C exec -T db dropdb -U nhl --if-exists --force nhl_restore_old || true
$C exec -T db psql -U nhl -d postgres -c 'ALTER DATABASE nhl RENAME TO nhl_restore_old' 
$C exec -T db createdb -U nhl nhl
$C exec -T db pg_restore -U nhl -d nhl --no-owner < "$file"
$C run --rm tools pnpm db:migrate
echo "== Refreshing the sandbox from the restored data"
$C run --rm tools pnpm sandbox reset || echo "   Sandbox refresh failed; the real site is fine. Retry: $C run --rm tools pnpm sandbox reset"
$C up -d
echo "Restored. The previous database is kept as nhl_restore_old; drop it once the site looks right:"
echo "  $C exec db dropdb -U nhl nhl_restore_old"
