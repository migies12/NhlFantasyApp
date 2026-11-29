#!/usr/bin/env bash
# Backs up the live database to deploy/backups/nhl-<date>.dump and keeps the newest 14.
# Restore one with: bash deploy/restore.sh deploy/backups/<file>.dump
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p deploy/backups
f="deploy/backups/nhl-$(date -u +%Y%m%d-%H%M).dump"
docker compose --env-file deploy/.env -f deploy/docker-compose.yml exec -T db pg_dump -U nhl -Fc nhl > "$f.part"
mv "$f.part" "$f"
ls -1t deploy/backups/nhl-*.dump | tail -n +15 | xargs -r rm --
echo "Backup: $f ($(du -h "$f" | cut -f1))"
