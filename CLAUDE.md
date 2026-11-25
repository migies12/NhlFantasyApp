# Notes for Claude

- pnpm + Turborepo monorepo. Internal packages export TypeScript source (no build step); the web app transpiles them.
- Run `pnpm typecheck` and `pnpm test` before committing. The ingest test spins up PGlite with the real migrations.
- Schema changes: edit `packages/db/src/schema.ts`, then `pnpm db:generate`. Never hand-edit generated SQL.
- Keep `packages/stats` free of I/O. Keep NHL API knowledge in `packages/nhl-api` and the normalizers.
- The NHL API is unofficial; any field may be missing. Types mark those optional.
- Personal, non-commercial project. Credit MoneyPuck wherever their data is shown.
