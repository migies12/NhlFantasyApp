# Polish and small fixes

Running list of small bugs and UX polish Mig reports. Fixed in batches on a `feature/polish` branch,
one deploy per batch (Mig says "deploy" in the polish thread). Newest batch first.

## Batch 1 (2026-11-27)

- [x] **Small animations.** Pages ease in on navigation (`app/template.tsx`, `app/leagues/[id]/template.tsx`),
  a thin progress bar runs along the top while a link loads (`NavProgress`), buttons and tabs press in,
  clickable cards lift slightly, messages pop in, and moved players flash in the lineup editor.
  All of it is off for people whose device asks for reduced motion. CSS lives at the end of `globals.css`.
- [x] **Multi-position players (C/LW and so on), like ESPN and Yahoo.** Eligibility comes from how a forward
  was used in the regular season (this season and last): a winger who took 5+ faceoffs in at least half his
  games (min. 5 games) adds C; a listed center who took at most 1 faceoff in at least half his games adds the
  wing on his shooting side. D and G stay as listed. Rule: `eligibilityFrom` in `packages/league/src/positions.ts`;
  computed per process and cached 30 minutes (`eligibilityService.ts`), no new table. Lineup slots, the
  draft's roster fit, adds, waiver claims, Start Active and Auto-set week all use it (slot filling is a
  matching now, so a C/LW slides to LW when a pure C needs the C spot). League pages show "C/LW"; the
  player page shows a "Fantasy C/RW" badge. The main stats Players page still uses NHL listed positions.
- [x] **League context stays while browsing.** Opening any league page remembers the league (cookie
  `rinklab-league`, set in `proxy.ts`); every other page then shows a slim bar with the league, My team,
  Scoreboard, Players and Standings until "Leave league view" is pressed.

## Ideas noticed along the way (not done)

- League setting to choose eligibility: NHL listed only / multi-position (current) / commissioner overrides.
- Left/right wing switching (LW/RW) can't be read from faceoffs; line-combination data could add it later.
- Player names in the main stats explorer could show fantasy eligibility when a league is selected.
