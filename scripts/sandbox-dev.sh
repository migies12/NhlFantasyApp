#!/bin/zsh
# Runs the web app in sandbox mode: database nhl_sandbox, port 3003, account switcher on.
# Usage: pnpm sandbox:dev            development server (make the data first with: pnpm sandbox reset)
#        pnpm sandbox:start          production build + server, for the "Try the sandbox" toggle on the shared site
# The shared site's address must be a trusted origin: set SANDBOX_PUBLIC_URL (default: the ngrok link in .env).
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
export RINK_LAB_SANDBOX=1
# Visitors reach this server both directly and through the shared site, so the origin comes from each request.
unset BETTER_AUTH_URL
PUBLIC_URL=${SANDBOX_PUBLIC_URL:-$(grep -E '^BETTER_AUTH_URL=' "$ROOT/.env" ~/repos/nhl-stats-main/.env 2>/dev/null | head -1 | cut -d= -f2-)}
export BETTER_AUTH_TRUSTED_ORIGINS="http://localhost:$PORT${PUBLIC_URL:+,$PUBLIC_URL}"
cd "$ROOT/apps/web"
if [[ "$1" == "start" ]]; then
  # Its own build folder, so it never touches a .next another server is using.
  export NEXT_DIST_DIR=.next-sandbox
  pnpm exec next build
  exec pnpm exec next start -p "$PORT"
fi
exec pnpm exec next dev -p "$PORT"
