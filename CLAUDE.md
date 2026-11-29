# Rink Lab: instructions for coding agents

Rink Lab (working name) is a personal, non-commercial NHL stats explorer growing into a fully customizable
fantasy hockey app: everything ESPN or Yahoo offer, plus deeper stats and rules you can bend.
It is built feature by feature, web first, with a phone app (Expo) later.

Read these before starting work:

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): how the pieces fit, the data model and the rules that keep it scalable
- [docs/ROADMAP.md](docs/ROADMAP.md): what is built, what is missing and the order we plan to build it
- [docs/OPERATIONS.md](docs/OPERATIONS.md): running locally, data refresh, the live server and deploys
- [docs/ISSUES.md](docs/ISSUES.md): running list of bugs, polish and missing features Mig reports (Broken, Polish, Missing), fixed in batches
- [docs/DESIGN.md](docs/DESIGN.md): the "Card set" design rules. **Every UI change follows docs/DESIGN.md.**

`AGENTS.md` points here so every coding agent reads the same rules.

## Stack

pnpm + Turborepo monorepo, TypeScript everywhere, Next.js 16 (App Router, React 19, Tailwind 4) in `apps/web`,
Postgres with Drizzle ORM, Better Auth for accounts, Vitest (with PGlite for database tests).
Internal packages export TypeScript source (no build step); the web app transpiles them.

Next.js 16 differs from older versions. Before writing Next.js code, read the relevant guide in
`apps/web/node_modules/next/dist/docs/` and heed deprecation notices. (`next dev` writes `apps/web/AGENTS.md`
with the same warning.)

## Before you commit

- Run `pnpm typecheck` and `pnpm test`. The ingest and league tests spin up PGlite with the real migrations.
- Never run `next build` in a checkout a live server is serving from: it overwrites `.next`. See OPERATIONS.md.
- Commit on a feature branch (`feature/<name>`, `fix/<name>`, `docs/<name>`). Merging to `main` and deploying
  need Mig's go-ahead.

## Conventions

**Where code goes**

- Business logic lives in shared packages, never in the UI. The web app (and later the phone app) only calls package functions.
  - `packages/stats`: pure stats math. No I/O, no Postgres, no HTTP.
  - `packages/nhl-api`: everything that knows the NHL API's shape. The API is unofficial; any field may be missing, so types mark those optional.
  - `packages/db`: schema, migrations and read queries.
  - `packages/league`: fantasy rules and use cases (leagues, scoring, drafts, rosters, waivers, profiles).
- `@nhl/league/rules` is the pure entry point (no database). Client components must import from it.
  The root `@nhl/league` entry includes database service code and breaks browser bundles.
- Web pages are server components that read Postgres. The app never calls the NHL API at request time;
  ingest jobs load data ahead of time.

**Security and ownership**

- The server enforces every permission. Use `can(role, action)` from `packages/league/src/permissions.ts`
  and check ownership (the signed-in user manages that team, owns that claim or profile) inside the
  `@nhl/league` service function, not only in the UI. Hiding a button is not a permission check.
- Non-members asking for a league get `not_found`, not `forbidden`, so league ids don't leak.
- API routes go through `api()` in `apps/web/src/lib/api.ts`, which resolves the session (cookie or bearer,
  ready for a phone app) and maps `LeagueError` codes to HTTP statuses. Throw `LeagueError`, don't build responses by hand.
- Invite tokens are stored only as hashes. Never log secrets or tokens.

**Data and the database**

- Schema changes: edit `packages/db/src/schema.ts`, then `pnpm db:generate`. Never hand-edit generated SQL.
- Migrations are numbered in order (`0000_…`, `0001_…`) and shared by every branch. Several threads work in
  parallel, so before generating one, check the highest number on `main` and on open feature branches,
  and say which number you took. If two branches collide, regenerate on the later branch after rebasing.
- Fact tables (`games`, `events`, `shifts`, `player_game_stats`…) mirror the NHL source. Fantasy features
  add new tables; they never change fact tables.
- Every state-changing league action writes a row to `league_activity` (append-only log) in the same transaction.
- Roster rows are never deleted: releasing a player sets `releasedAt`, so history stays auditable.
- Moves that can race (draft picks, adds, drops, claims) lock the league or draft row inside a transaction.
- League settings are versioned JSON (`LeagueSettings.version`). Read them with `readSettings()`, which fills
  sections that older rows lack. New rule families (trades, matchups) get their own section.
- Scoring is versioned per league: edited in place while the league is in `setup`, a new dated version once active.
- Time-dependent functions take a `now` (or `today`) argument so tests can control the clock.

**Product and data rules**

- Credit MoneyPuck wherever their data is shown. Don't scrape them; we need their permission first.
- Be polite to the NHL API (the client already rate limits at 250 ms and retries).
- Write user-facing copy in plain language.
- Every UI change follows [docs/DESIGN.md](docs/DESIGN.md) (tokens and shared classes in `apps/web/src/app/globals.css`; mock-up in `docs/design/card-set-preview.html`).

## Shared machine rules

Several Claude threads work on this Mac at once.

- `~/repos/nhl-stats-main` has `main` checked out and serves the live site on port 3000 (shared with friends
  through ngrok). Don't stop it, rebuild it or switch its branch without Mig's go-ahead.
- `~/repos/nhl-stats` is the development checkout; another thread may be on a feature branch there with a
  dev server on port 3001 using the `nhl_dev` database. Don't switch its branch or stop its server.
- Live data is the `nhl` database; development uses `nhl_dev` (same Docker Postgres).
- Auto-refresh (`pnpm refresh:on`) exists but stays off by Mig's choice. During games the live watcher
  (`pnpm ingest live`, see OPERATIONS.md) keeps the live database current; otherwise refresh with `pnpm ingest today`.
