# Architecture

## Data flow

1. **Fetch** (`packages/nhl-api`): typed calls to the NHL API, rate limited, retried on 429/5xx.
2. **Store raw** (`raw_api_responses`): every payload is saved, so stats can be recomputed later without refetching.
3. **Normalize** (`packages/stats/normalize.ts`): play-by-play becomes source-agnostic `GameEvent`s (strength state, shot distance and angle, players involved). Shift charts become `Shift`s.
4. **Derive** (`packages/stats`): on-ice Corsi/Fenwick/goals per strength, TOI per strength from shifts.
5. **Persist** (`apps/ingest/jobs.ts`): one transaction per game, idempotent (reprocessing replaces the game's rows).
6. **Serve** (`apps/web`): server components read from Postgres only; the app never calls the NHL API at request time.

## Schema layers

| Layer | Tables | Rule |
| --- | --- | --- |
| Raw | `raw_api_responses` | Append only |
| Facts | `teams`, `players`, `games`, `events`, `shifts`, `player_game_stats` | Mirrors the source, per game |
| Derived | `player_game_onice` | Always recomputable from facts |
| App features (future) | `users`, `leagues`, `rosters`, `drafts`, `trades`, ... | New tables only; never change fact tables |

## Design rules that keep it scalable

- **Stats logic is pure and source-agnostic.** `packages/stats` knows nothing about Postgres or HTTP. Adding MoneyPuck or another provider means writing a mapper into `GameEvent`/`Shift`, not changing the math. The same package will run inside a React Native app.
- **Packages are the seams.** Web, ingest and a future mobile app (`apps/mobile`, Expo) all depend on the same packages. Turborepo builds and tests only what changed.
- **Read models over live computation.** Expensive stats are computed once at ingest. When pages get slow, add materialized views or summary tables in `packages/db`, not in the web app.
- **Migrations are code.** Change `packages/db/src/schema.ts`, run `pnpm db:generate`, commit the SQL in `packages/db/migrations`.
- **Fantasy scoring is data.** A rule set is a map of stat → weight, so any league format can be stored per league later.

## Adding a feature (checklist)

1. New raw data? Add the endpoint + types in `packages/nhl-api`.
2. New stat? Write it as a pure function with a test in `packages/stats`.
3. Needs storage? Add tables in `packages/db/src/schema.ts`, generate a migration, add a query in `queries.ts`.
4. Compute it in `apps/ingest/src/jobs.ts` (`processGame`) or a new job.
5. Show it in `apps/web`.

## Roadmap

1. Stats explorer (this milestone)
2. Accounts, watchlists, player comparison, custom stat formulas; MoneyPuck xG; goalie explorer
3. Leagues with custom scoring and roster rules, weekly matchups
4. Draft room (snake and auction)
5. Trades and waivers
6. Live scoring, notifications, Expo phone app
