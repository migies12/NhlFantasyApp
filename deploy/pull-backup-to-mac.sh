#!/usr/bin/env bash
# Run on the Mac. Copies the server's newest nightly backup to ~/rinklab-backups, so a copy lives off the server.
#   bash deploy/pull-backup-to-mac.sh <server-ip> [path/to/ssh-key]
set -euo pipefail
ip=${1:?usage: bash deploy/pull-backup-to-mac.sh <server-ip> [ssh-key]}
key=${2:-$HOME/.ssh/oracle-rinklab.key}
mkdir -p "$HOME/rinklab-backups"
latest=$(ssh -i "$key" "ubuntu@$ip" 'ls -1t ~/rinklab/deploy/backups/nhl-*.dump | head -1')
scp -i "$key" "ubuntu@$ip:$latest" "$HOME/rinklab-backups/"
echo "Saved $HOME/rinklab-backups/$(basename "$latest")"
