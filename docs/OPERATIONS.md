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

Refresh is manual for now (`pnpm ingest today`). A macOS LaunchAgent can run it every 30 minutes
(`pnpm refresh:on`, `refresh:status`, `refresh:off`; logs in `.logs/`), but Mig keeps it off.
Once hosted, `.github/workflows/nightly-ingest.yml` runs `pnpm ingest daily` every morning.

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

## CI

`.github/workflows/ci.yml` runs install, typecheck, tests and the web build on pushes to `main` and on pull requests.
It starts working once the repository is on GitHub.

## Hosting (proposed, not done)

Vercel for the web app and Neon for Postgres. Set `DATABASE_URL`, `BETTER_AUTH_SECRET` and `BETTER_AUTH_URL`
in Vercel, add `DATABASE_URL` as a GitHub Actions secret for the nightly ingest, and add scheduled jobs for
game-day refreshes and waiver processing. Images are stored in Postgres today; move them to object storage
(for example Vercel Blob or S3) if they grow.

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
