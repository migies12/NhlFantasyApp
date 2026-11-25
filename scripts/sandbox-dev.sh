#!/bin/zsh
# Runs the web app in sandbox mode: database nhl_sandbox, port 3003, account switcher on.
# Usage: pnpm sandbox:dev   (make the data first with: pnpm sandbox reset)
set -e
ROOT=${0:A:h:h}
ENV_FILE="$ROOT/.env.sandbox"
if [[ ! -f "$ENV_FILE" ]]; then
  # Its own auth secret, so sandbox sessions mean nothing to the live site.
  echo "BETTER_AUTH_SECRET=$(openssl rand -base64 32)" > "$ENV_FILE"
  echo "Created $ENV_FILE"
fi
source "$ENV_FILE"
PORT=${SANDBOX_PORT:-3003}
export BETTER_AUTH_SECRET
export DATABASE_URL=${SANDBOX_DATABASE_URL:-postgres://nhl:nhl@localhost:5432/nhl_sandbox}
export BETTER_AUTH_URL=http://localhost:$PORT
export RINK_LAB_SANDBOX=1
cd "$ROOT/apps/web"
exec pnpm exec next dev -p "$PORT"
