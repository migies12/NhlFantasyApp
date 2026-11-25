#!/bin/zsh
# One auto-refresh run: today's scores, finished games, confirmed starting goalies and
# special-teams units (`pnpm ingest today`). Run by the com.rinklab.refresh LaunchAgent.
# If the database isn't reachable (Docker/Postgres not running) it records a skip and exits 0.
set -u
REPO="${0:A:h:h}"
LOGS="$REPO/.logs"
mkdir -p "$LOGS"
cd "$REPO" || exit 0
export PATH="/opt/homebrew/bin:/usr/local/bin:/Applications/Docker.app/Contents/Resources/bin:/usr/bin:/bin:/usr/sbin:/sbin"

now() { date -u +%Y-%m-%dT%H:%M:%SZ; }
record() { # status, message
  printf '{"at":"%s","status":"%s","message":"%s"}\n' "$(now)" "$1" "${2//\"/\'}" > "$LOGS/last-run.json"
}

# Is the database accepting connections? (2 s TCP check against DATABASE_URL's host:port)
if ! node -e '
  require("node:process").loadEnvFile?.(".env");
  const u = new URL(process.env.DATABASE_URL ?? "postgres://localhost:5432");
  const s = require("node:net").connect({ host: u.hostname, port: Number(u.port || 5432) });
  s.setTimeout(2000, () => process.exit(1));
  s.on("connect", () => process.exit(0)).on("error", () => process.exit(1));
' 2>/dev/null; then
  record skipped "Database not reachable (is Docker running?)"
  echo "$(now) skipped: database not reachable"
  exit 0
fi

echo "$(now) refresh started"
if out=$(pnpm -s ingest today 2>&1); then
  summary=$(print -r -- "$out" | tail -n 1 | tr -d '\n' | cut -c1-300)
  record ok "$summary"
  echo "$(now) ok: $summary"
else
  summary=$(print -r -- "$out" | grep -iE "error|fail" | tail -n 1 | tr -d '\n' | cut -c1-300)
  record failed "${summary:-pnpm ingest today failed}"
  print -r -- "$out" | tail -n 20
  echo "$(now) failed"
fi
exit 0
