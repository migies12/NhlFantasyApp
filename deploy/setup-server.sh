#!/usr/bin/env bash
# First-time setup of a fresh Ubuntu server (Oracle Cloud Ampere A1). Run once, on the server, as the "ubuntu" user:
#   curl -fsSL https://raw.githubusercontent.com/migies12/NhlFantasyApp/main/deploy/setup-server.sh | bash
# Safe to run again: it skips what is already done.
set -euo pipefail
REPO_URL=${REPO_URL:-https://github.com/migies12/NhlFantasyApp.git}
APP_DIR=${APP_DIR:-$HOME/rinklab}

echo "== Updating Ubuntu and turning on automatic security updates"
sudo apt-get update -y
sudo DEBIAN_FRONTEND=noninteractive apt-get upgrade -y
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y git curl ca-certificates openssl unattended-upgrades
sudo dpkg-reconfigure -f noninteractive unattended-upgrades

if ! command -v docker >/dev/null; then
  echo "== Installing Docker"
  # Docker's script can ask for a package that older Ubuntu releases lack (docker-model-plugin on 20.04).
  # It sets up Docker's package source first, so fall back to installing just the parts we need.
  curl -fsSL https://get.docker.com | sudo sh || sudo apt-get install -y \
    docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
fi
sudo usermod -aG docker "$USER"
sudo systemctl enable --now docker

# A little swap so a big build can never run the server out of memory.
if ! swapon --show | grep -q /swapfile; then
  echo "== Adding 4 GB of swap"
  sudo fallocate -l 4G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
  echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null
fi

echo "== Getting the code"
if [[ -d "$APP_DIR/.git" ]]; then git -C "$APP_DIR" pull --ff-only; else git clone "$REPO_URL" "$APP_DIR"; fi
cd "$APP_DIR"

if [[ ! -f deploy/.env ]]; then
  echo "== Creating deploy/.env with fresh secrets"
  cp deploy/.env.example deploy/.env
  sed -i "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=$(openssl rand -hex 24)|" deploy/.env
  sed -i "s|^BETTER_AUTH_SECRET=.*|BETTER_AUTH_SECRET=$(openssl rand -base64 32)|" deploy/.env
  sed -i "s|^SANDBOX_AUTH_SECRET=.*|SANDBOX_AUTH_SECRET=$(openssl rand -base64 32)|" deploy/.env
  chmod 600 deploy/.env
fi

echo "== Scheduling nightly backups and the morning data refresh"
sed "s|__APP_DIR__|$APP_DIR|g; s|__USER__|$USER|g" deploy/rinklab.cron | sudo tee /etc/cron.d/rinklab >/dev/null
sudo chmod 644 /etc/cron.d/rinklab
mkdir -p "$APP_DIR/deploy/backups" "$APP_DIR/deploy/logs"

cat <<MSG

Setup done. Next:
  1. Fill in PUBLIC_URL, NGROK_AUTHTOKEN and NGROK_DOMAIN:   nano $APP_DIR/deploy/.env
  2. Log out and back in (so Docker works without sudo), then:  bash $APP_DIR/deploy/deploy.sh
MSG
