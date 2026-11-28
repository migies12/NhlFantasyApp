# Issues

Problems and wishes Mig spots while using the app. Anyone can add one: a sentence (and a screenshot if it helps)
in the project chat is enough, and it gets written down here.

## How it works

Each issue gets one tag:

| Tag | Means | When it gets done |
| --- | --- | --- |
| **Broken** | Something doesn't work or shows wrong data | Right away, before anything else |
| **Polish** | Works, but feels or looks off (animations, layout, wording, navigation) | In a weekly batch |
| **Missing** | A feature that isn't there yet | Moves to the [roadmap](ROADMAP.md) and is built in plan order |

The weekly routine: clear every Broken item, do a batch of Polish, then go back to the next roadmap feature.
Polish and Broken fixes are built in batches on a `feature/polish` branch, one deploy per batch (Mig says "deploy"
in the polish thread). Each batch gets a short note under Batch notes below.
That keeps polish from swallowing feature work, and the reverse. When an issue is fixed, move it to Done with
the date and the branch or commit.

## Open

| # | Tag | Issue | Reported |
| --- | --- | --- | --- |
| 4 | Missing | League setting for position eligibility: NHL listed only, multi-position (current) or commissioner overrides | 2026-11-27 |
| 5 | Missing | Left/right wing eligibility (LW/RW) can't be read from faceoffs; line-combination data could add it later | 2026-11-27 |
| 6 | Polish | The main stats Players page could show fantasy eligibility (C/LW) when a league is selected | 2026-11-27 |

## Done

| # | Tag | Issue | Fixed |
| --- | --- | --- | --- |
| 1 | Missing | Players with two positions (for example C/LW) should be eligible for both slots, like ESPN and Yahoo | 2026-11-28, polish batch 1 |
| 2 | Polish | My team disappears too easily: once in a league, stay in it until leaving on purpose | 2026-11-28, polish batch 1 |
| 3 | Polish | Small animations on page interactions (tabs, buttons, lineup moves) | 2026-11-28, polish batch 1 |

## Batch notes

How each batch was built, for whoever works on these areas next. Newest batch first.

### Batch 1 (2026-11-27)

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
