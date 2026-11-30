# Architecture

Rink Lab has two halves that share one database: a **stats pipeline** that loads NHL data ahead of time,
and a **fantasy layer** (accounts, leagues, drafts, rosters, waivers) built on top of it.

```
 NHL web + stats APIs
        │  (rate limited, retried)
        ▼
 packages/nhl-api ──► apps/ingest (CLI jobs) ──► packages/stats (pure math)
                              │
                              ▼
                     Postgres (packages/db: schema, migrations, queries)
                              ▲
                              │
 packages/league (fantasy rules + use cases) ◄── apps/web (Next.js pages, server actions, JSON API)
                                                     ▲
                                        browsers today, Expo phone app later
```

## Workspace

| Path | Package | What it is |
| --- | --- | --- |
| `apps/web` | `@nhl/web` | Next.js 16 app: stats explorer, player and team pages, scoring sandbox, leagues, draft room, waivers, profiles |
| `apps/ingest` | `@nhl/ingest` | Command-line jobs that load NHL data into Postgres (`pnpm ingest …`) |
| `packages/nhl-api` | `@nhl/api` | Typed client for the NHL web and stats APIs, plus the HTML shift-report fallback |
| `packages/stats` | `@nhl/stats` | Pure stats engine: event normalization, strength states, Corsi/Fenwick, TOI by situation, PP/PK unit inference, fantasy scoring math |
| `packages/db` | `@nhl/db` | Drizzle schema, numbered migrations and shared read queries (skater/goalie tables, lineups, fantasy player pool) |
| `packages/league` | `@nhl/league` | Fantasy rules (`./rules`, pure) and use cases (root entry, uses the database) |

## Stats pipeline

1. **Fetch** (`packages/nhl-api`): typed calls, 250 ms between requests, retries on 429/5xx.
2. **Store raw** (`raw_api_responses`): every payload is kept, so stats can be recomputed without refetching.
3. **Normalize** (`packages/stats/normalize.ts`): play-by-play becomes source-agnostic `GameEvent`s
   (strength state, shot distance and angle, players involved); shift charts become `Shift`s.
4. **Derive** (`packages/stats`): on-ice shot attempts and goals per strength, TOI per strength, PP1/PP2/PK1/PK2 units from recent games.
5. **Persist** (`apps/ingest/src/jobs.ts`): one transaction per game, idempotent (reprocessing replaces the game's rows).
   Other jobs sync the schedule, standings, rosters, confirmed starting goalies and special-teams units.
6. **Serve** (`apps/web`): server components read Postgres only. The app never calls the NHL API at request time.

Ingest commands are listed in [OPERATIONS.md](OPERATIONS.md).

## Fantasy layer

`packages/league` is the only code that writes league tables. Each use case:

1. Loads the caller's membership and checks `can(role, action)` plus ownership (is this the user's team, claim, profile).
2. Validates input with the pure rules (`parseSettings`, `parseName`, scoring parsers…), throwing `LeagueError` on bad input.
3. Writes in one transaction, locking the league or draft row when moves could race.
4. Appends a `league_activity` row describing what happened.

The web app calls these functions from server actions (`apps/web/src/app/leagues/actions.ts`) and from JSON
routes under `apps/web/src/app/api/`. The JSON routes use the `api()` wrapper, which accepts cookie or bearer
sessions, so the same endpoints will serve a phone app.

### Lifecycle

- **League**: `setup → drafting → active → complete` (`leagues.status`).
- **Draft**: `scheduled → in_progress ⇄ paused → complete`. Snake order; every pick slot exists up front with
  a current owner (`teamId`) and an original owner, so picks can be traded later. Expired pick clocks autopick
  from the league-ranked player pool. Clients poll `GET /api/leagues/:id/draft`.
- **Rosters**: `roster_entries` rows are never deleted; a release sets `releasedAt`. A partial unique index keeps
  a player on at most one team per league.
- **Waivers**: rolling priority. A dropped player sits on `player_waivers` for `settings.waivers.periodDays`;
  claims settle lazily whenever league data is read (`processWaivers`), and `processAllDueWaivers` exists for a scheduled job.
  Free agents are players with no active roster entry and no open waiver row.
- **Scoring**: `league_scoring_versions` holds a weight per stat, split into skater and goalie sections.
  Edited in place during `setup`, versioned by effective date once active.

### Settings

`leagues.settings` is JSON shaped by `LeagueSettings` in `packages/league/src/settings.ts`: team count,
roster slots (C, LW, RW, D, UTIL, G, BN, IR) and waiver rules. It carries a `version`; `readSettings()` upgrades
older rows by filling missing sections with defaults. Trades, matchups and playoffs should each add their own section.

### Accounts and images

Better Auth (email and password) stores `users`, `sessions`, `accounts` and `verifications` in our Postgres.
`fantasy_teams` are separate from users (`managerUserId`), so a team can change hands. Avatars and team logos
are resized in the browser and stored in the `images` table, served from `/api/images/:id`.

## Schema layers

| Layer | Tables | Rule |
| --- | --- | --- |
| Raw | `raw_api_responses`, `ingest_runs` | Append only |
| Facts | `teams`, `players`, `games`, `events`, `shifts`, `player_game_stats`, `game_starters`, `game_clock` | Mirror the NHL source, per game. During a game the live watcher rewrites its rows every minute; `processedAt` is set only by the final pass |
| Derived | `player_game_onice`, `team_units` | Always recomputable from facts |
| Reports | `player_injuries` | Current injury report from ESPN (IR, IR-LT, IR-NR, OUT, DTD, SUSP), replaced whole by every sync. Labels live in `@nhl/league/rules` (`injuryLabel`); the web app loads the report once per page (`app/template.tsx`) and `<InjuryTag playerId>` shows it in any player row |
| Reports | `player_news`, `player_news_seen` | Player news (RotoWire notes via ESPN, last 30 days) and when each user last opened a player's news. `template.tsx` loads each player's newest time plus the user's seen times once per page; `<NewsButton playerId name>` (next to `<InjuryTag>`) shows the icon, the red dot (`hasUnseenNews` in `@nhl/league/rules`) and the popup. Player-row popups share the frame in `components/Popup.tsx` |
| Accounts | `users`, `sessions`, `accounts`, `verifications`, `user_profiles`, `images` | Owned by Better Auth and profiles |
| Fantasy | `leagues`, `league_members`, `fantasy_teams`, `league_scoring_versions`, `league_invites`, `league_activity`, `drafts`, `draft_picks`, `roster_entries`, `player_waivers`, `waiver_claims` | New tables only; never change fact tables |

## Design rules that keep it scalable

- **Logic lives in packages.** Web, ingest and the future phone app (`apps/mobile`, Expo) share the same packages.
  UI code renders and calls; it doesn't decide rules.
- **Stats math is pure and source-agnostic.** Adding MoneyPuck or our own xG model means mapping into
  `GameEvent`/`Shift` or adding a pure function, not changing the pipeline.
- **The server enforces permissions and ownership**, in the use case, for every entry point.
- **Read models over live computation.** Expensive stats are computed at ingest. When pages get slow, add
  summary tables or materialized views in `packages/db`, not caching in the web app.
- **Everything is auditable.** `league_activity` and never-deleted roster rows let us show history and undo mistakes.
- **Rules are data.** Scoring weights, roster slots and waiver periods are stored per league, so new formats
  are settings, not forks of the code.
- **Inject the clock.** Use cases take `now`, so drafts, waivers and matchups are testable.

## Adding a feature (checklist)

1. New raw data? Add the endpoint and types in `packages/nhl-api`.
2. New stat? A pure function with a test in `packages/stats`; compute it in `apps/ingest/src/jobs.ts`.
3. New storage? Tables in `packages/db/src/schema.ts`, then `pnpm db:generate` (check the next migration number first).
4. New fantasy behavior? Pure rules in `packages/league/src/*.ts` (exported from `rules.ts` if the browser needs them),
   a use case that checks permissions and ownership, writes in a transaction and logs to `league_activity`, and a PGlite test.
5. Expose it with a server action or an `api()` route, then build the page in `apps/web`.
6. Update [ROADMAP.md](ROADMAP.md).
