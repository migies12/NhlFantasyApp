# Rink Lab (working name)

A personal NHL stats explorer and fantasy hockey app: the features of ESPN or Yahoo fantasy, deeper stats than
they show, and league rules you can customize. Today it has a stats explorer, accounts, leagues with invites,
custom scoring, a snake draft room, free agents and waivers.

## What's here

| Path | What it is |
| --- | --- |
| `apps/web` | Next.js web app: skater and goalie explorer, player and team pages, leagues, draft room, waivers, profiles |
| `apps/ingest` | Command-line jobs that pull NHL data into Postgres (run nightly) |
| `packages/nhl-api` | Typed client for the NHL web and stats APIs, with rate limiting and retries |
| `packages/stats` | Pure stats engine: strength states, Corsi/Fenwick, TOI by situation, shot geometry, fantasy scoring |
| `packages/db` | Postgres schema (Drizzle), migrations and shared queries |
| `packages/league` | Fantasy rules and use cases: leagues, scoring, drafts, rosters, waivers, profiles |

More docs:

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): how the pieces fit and how to add features
- [docs/ROADMAP.md](docs/ROADMAP.md): what's built, what's missing and what's next
- [docs/OPERATIONS.md](docs/OPERATIONS.md): data refresh, the live server and deploys
- [CLAUDE.md](CLAUDE.md): conventions for coding agents (and humans)

## Run it locally (Mac)

You need Node 22+, pnpm (`npm i -g pnpm`) and Docker Desktop (or any Postgres).

```bash
pnpm install
cp .env.example .env          # then set BETTER_AUTH_SECRET (openssl rand -base64 32)
docker compose up -d          # local Postgres on port 5432
pnpm db:migrate               # create tables
pnpm ingest season            # backfill the current season (takes a while: ~3 requests per game)
pnpm dev                      # http://localhost:3000
```

Other ingest commands:

```bash
pnpm ingest daily             # last 3 days + next 2 weeks of schedule, standings, rosters, finished games
pnpm ingest today             # quick game-day refresh: scores, finished games, confirmed starters, PP/PK units
pnpm ingest units             # recompute PP1/PP2/PK1/PK2 from each team's last 5 games
pnpm ingest season 20252026   # backfill a past season
pnpm ingest game 2026020100   # reprocess one game
```

## Auto-refresh on game days (Mac)

Special-teams units, finished games and confirmed starting goalies update when `pnpm ingest today` runs.
To have your Mac run it every 30 minutes while you're logged in:

```bash
pnpm refresh:on       # install and start the background job (runs once right away)
pnpm refresh:status   # on/off, when it last ran and what happened
pnpm refresh:off      # stop it and remove it
```

It's a macOS LaunchAgent (`~/Library/LaunchAgents/com.rinklab.refresh.plist`) that runs
`scripts/refresh-job.sh` from this folder. Logs go to `.logs/refresh.log` and the last result to
`.logs/last-run.json`. If Docker/Postgres isn't running it records "skipped" and does nothing else.

## Tests

```bash
pnpm test        # unit tests + an ingest test against an in-memory Postgres (PGlite)
pnpm typecheck
```

## Hosting later

- Database: Supabase or Neon free tier. Put the connection string in `DATABASE_URL`.
- Web: Vercel. Set `DATABASE_URL` in project settings.
- Nightly data: `.github/workflows/nightly-ingest.yml` runs `pnpm ingest daily` every morning. Add `DATABASE_URL` as a repository secret.

## Data sources and terms

- NHL web API (`api-web.nhle.com`, `api.nhle.com/stats/rest`): free, unofficial and undocumented. Endpoints can change. The client is polite (250 ms between requests).
- MoneyPuck (planned for expected goals): free for non-commercial use with visible credit. Download their CSVs; do not scrape.

This project is for personal, non-commercial use.
