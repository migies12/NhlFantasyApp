#!/usr/bin/env bash
# Run on the Mac. Backs up the live `nhl` database from Docker and copies it to the server.
#   bash deploy/copy-db-from-mac.sh <server-ip> [path/to/ssh-key]
# Then, on the server: bash ~/rinklab/deploy/restore.sh ~/nhl-from-mac.dump
set -euo pipefail
ip=${1:?usage: bash deploy/copy-db-from-mac.sh <server-ip> [ssh-key]}
key=${2:-$HOME/.ssh/oracle-rinklab.key}
container=${DB_CONTAINER:-nhl-stats-db-1}
f="$HOME/nhl-backup-$(date +%Y%m%d-%H%M).dump"
echo "== Backing up the Mac's nhl database to $f"
docker exec "$container" pg_dump -U nhl -Fc nhl > "$f"
echo "   $(du -h "$f" | cut -f1)"
echo "== Copying it to the server"
scp -i "$key" "$f" "ubuntu@$ip:nhl-from-mac.dump"
echo "Done. The Mac copy stays at $f as a safety net."
