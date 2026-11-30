# Operations

## Run it locally (Mac)

You need Node 22+, pnpm and Docker Desktop (or any Postgres).

```bash
pnpm install
cp .env.example .env          # set BETTER_AUTH_SECRET (openssl rand -base64 32)
docker compose up -d          # Postgres on port 5432
pnpm db:migrate
pnpm ingest season            # backfill the current season (slow: ~3 requests per game)
pnpm dev                      # http://localhost:3000
```

Environment variables (`.env`):

| Name | Needed | Notes |
| --- | --- | --- |
| `DATABASE_URL` | yes | Live data is the `nhl` database, development uses `nhl_dev` |
| `BETTER_AUTH_SECRET` | yes | Signs sessions |
| `BETTER_AUTH_URL` | no | Public URL; when unset the request origin is used. `.env` sets it to the ngrok address, so a dev server on another port must override it (for example `BETTER_AUTH_URL=http://localhost:3001`) |
| `BETTER_AUTH_TRUSTED_ORIGINS` | no | Extra comma-separated origins |

## Loading data

```bash
pnpm ingest today             # game-day refresh: scores, finished games, confirmed starters, PP/PK units
pnpm ingest daily             # last 3 days + next 2 weeks of schedule, standings, rosters, finished games
pnpm ingest units             # recompute PP1/PP2/PK1/PK2 from recent games
pnpm ingest rosters           # rosters and player bios
pnpm ingest season 20252026   # backfill a season
pnpm ingest game 2026020100   # reprocess one game
pnpm ingest totals            # season totals for every player, 2010-11 to now (career tabs, past seasons on the Players page)
pnpm ingest totals 20262027   # just one season (re-run now and then to refresh this season's line)
```

### Live scores during games (`pnpm ingest live`)

The live watcher keeps today's games current so fantasy matchups move during NHL games:

- While any game is on, it reads the NHL score feed once a minute (one request), then each game in progress
  (boxscore, play-by-play, shifts) and writes the stats so far. Games stay unprocessed (`processedAt` empty)
  until they end, when the normal full pass runs, plus starting goalies.
- Period and clock go to `game_clock`, so lineups show "2nd 12:34" and live win chances only expect the rest of a game.
- With nothing on, it sleeps until 5 minutes before the next puck drop (at most 30 minutes at a time).
- Every 30 minutes (and when it starts) it re-reads the schedule for the past week and the next two and processes
  any finished game it missed, so a night the Mac slept through catches up on its own.
- When no game is on and the last full refresh is 12 hours old, it refreshes standings, rosters and player bios,
  PP/PK units, starting goalies and this season's NHL totals (job `watcher:daily` in `ingest_runs`). Standings
  also refresh after every final.
- Every 15 minutes (and when it starts) it replaces the injury report (`player_injuries`, job `watcher:injuries`)
  from ESPN's public NHL injuries feed: one request for the whole league. The NHL API has no injury feed. Reports
  are matched to NHL players by name and team; anyone we've never stored (long-term IR players aren't on the
  NHL's "current" rosters) is found with the NHL player search and added. `pnpm ingest injuries` runs it by hand
  and prints any names it couldn't match. An empty feed (an ESPN outage) keeps the last report.
- On the same 15-minute beat it adds new player news (`player_news`, job `watcher:news`): RotoWire's player notes from
  ESPN's public news feed (`now.core.api.espn.com/v1/sports/news?...&content=rotowire`, 50 a page, newest first).
  It stops at the first page holding an item it already has, so a pass is usually one request. Items are matched to
  NHL players by ESPN athlete id (remembered from earlier news and injury rows), then name and team, then NHL player
  search. Items older than 30 days are deleted. `pnpm ingest news [days]` runs it by hand (fills the last 7 days on
  an empty table). Which news each user has opened is in `player_news_seen` (the red dot on the news icon).
- Matchup, scoreboard and league home pages refresh themselves every 30 seconds while games are on and say
  "Live, updated just now". If the watcher stops, they say when scores were last updated instead.

Run it next to the live server (same Mac, so it is up exactly when the site is):

```bash
cd ~/repos/nhl-stats-main
nohup pnpm ingest live > .logs/live-watcher.log 2>&1 &
```

To keep the sandbox's copy of the NHL tables live as well (so "Try the sandbox" leagues score real games), set
`LIVE_ALSO_DATABASE_URLS` (comma-separated). The watcher writes each pass to those databases too, reusing the same
NHL responses:

```bash
LIVE_ALSO_DATABASE_URLS=postgres://nhl:nhl@localhost:5432/nhl_sandbox nohup pnpm ingest live > .logs/live-watcher.log 2>&1 &
```

`pnpm ingest live --once` runs a single pass. Stop it with `pkill -f "cli.ts live"`. It writes to the `DATABASE_URL`
in `.env` (the live `nhl` database).

`pnpm ingest today` is still the manual catch-up. A macOS LaunchAgent can run it every 30 minutes
(`pnpm refresh:on`, `refresh:status`, `refresh:off`; logs in `.logs/`), but Mig keeps it off; the live watcher covers game days.
On the Oracle server, cron runs `pnpm ingest daily` every morning (deploy/README.md). `.github/workflows/nightly-ingest.yml` is manual only.

## Checkouts and servers on Mig's Mac

| Place | Branch | Serves | Database |
| --- | --- | --- | --- |
| `~/repos/nhl-stats-main` | `main` | Live site, port 3000, shared through a reserved ngrok domain | `nhl` |
| `~/repos/nhl-stats` | feature branches | Dev server, port 3001 | `nhl_dev` |

The live server runs `pnpm start -p 3000` in `apps/web` of `nhl-stats-main`, started with `nohup`
(log: `.logs-web-3000.log`). ngrok runs with the same reserved domain every time, so `BETTER_AUTH_URL` never changes.

## Deploying to the live server

Ask Mig first: the restart means about a minute of downtime for friends using the link.

1. Merge the approved branch into `main` in `~/repos/nhl-stats-main` (fast-forward).
2. Back up the live database: `pg_dump` of `nhl`.
3. Apply migrations with the `.env` loaded: `pnpm db:migrate`.
4. Build: `pnpm --filter @nhl/web build` in `nhl-stats-main`. This overwrites the `.next` folder the live server
   is using, so restart straight away.
5. Restart `pnpm start -p 3000` and check the site through the ngrok link.
6. If the live watcher is running, restart it too (`pkill -f "cli.ts live"`, then start it as above, with
   `LIVE_ALSO_DATABASE_URLS` for the sandbox) so it runs the new code.

## CI

`.github/workflows/ci.yml` runs install, typecheck, tests and the web build on pushes to `main` and on pull requests.
It starts working once the repository is on GitHub.

## Hosting (Oracle Cloud)

Since 2026-11-30 the live site runs on an Oracle Cloud Always Free server (Ampere ARM, Toronto;
SSH as `ubuntu` with the key `~/.ssh/oracle-rinklab.key` on Mig's Mac) in Docker Compose: Postgres, the site, the sandbox,
the live watcher (also keeping `nhl_sandbox` live), the reserved ngrok link, nightly backups and the morning
`pnpm ingest daily`. Deploy with `bash ~/rinklab/deploy/deploy.sh` on the server. Setup, everyday commands and the
fallback are in [deploy/README.md](../deploy/README.md). The Mac sections above now describe development and the fallback.

## Sandbox (dev mode with fake leagues)

A separate database, `nhl_sandbox`, holds a copy of the real NHL data plus fake managers and leagues at every
stage (open spots, draft day, mid-draft, mid-season, playoffs, season over), so features can be tested alone.

```bash
pnpm sandbox reset    # recreate nhl_sandbox: migrations, copy NHL data from DATABASE_URL (read only), seed
pnpm sandbox seed     # replace only the fake accounts and leagues
pnpm sandbox stats    # re-copy the NHL data (after an ingest), then re-seed
pnpm sandbox:dev      # web app on http://localhost:3003 against nhl_sandbox
```

In sandbox mode a bar under the header lets you act as any fake manager, and `/sandbox` has "Act as" buttons and
draft helpers. It is on only when `RINK_LAB_SANDBOX=1`, the build is not production and the database name ends in
`_sandbox` (`packages/sandbox/src/config.ts`), so the live site never shows it. The CLI refuses any target database
not named `*_sandbox`. Fake accounts use emails ending `@sandbox.test`.

### "Try the sandbox" toggle on the shared site (temporary)

For the testing phase, visitors to the live site can switch into the sandbox and back. `apps/web/src/proxy.ts`
forwards every request from a browser with the `rinklab-mode=sandbox` cookie to the sandbox server, so it lives
at the same link. The sandbox server has its own database, auth secret and cookie names (`rinklab-sandbox.*`),
so entering it never signs anyone out of, or into, their real account.

- Sandbox server: `pnpm sandbox:start` (production build into `apps/web/.next-sandbox`, port 3003).
- Live server: start it with `RINK_LAB_SANDBOX_UPSTREAM=http://localhost:3003`. That shows "Try the sandbox"
  in the header; `/sandbox-mode/on` and `/sandbox-mode/off` set and clear the cookie.
- **Off switch:** restart the live server without `RINK_LAB_SANDBOX_UPSTREAM`. To remove the feature entirely,
  delete `proxy.ts` and `SandboxEntry` in `components/SandboxBar.tsx`.
