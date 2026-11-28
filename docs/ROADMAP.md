# Roadmap

Goal: a fantasy hockey app with everything ESPN and Yahoo offer, deeper stats than they show, and rules
each league can customize. Web first, phone app (Expo) later. Built one feature at a time.

Last updated: 2026-11-26 (Built and Known gaps refreshed).

## Built

**Stats**
- NHL API ingest: full season schedule, standings, rosters, play-by-play, shifts (with the HTML shift-report fallback), boxscores
- Every scoring stat except expected goals: including power-play and short-handed points, game-winning goals and faceoffs won and lost
- Skater explorer and goalie explorer with on-ice shot attempts and TOI by strength state, filterable by PP1/PP2 unit
- Player pages with Overview, Stats (NHL career by season, regular season and playoffs), Game log and Shot map tabs; team pages
- Season totals for every player since 2010-11 from the NHL stats API (`player_season_totals`), for past seasons and careers
- Players page stat windows (this season, last 30/15/7 days, past seasons), totals / per game / per 60, and a "plays on" day filter
- Power-play and penalty-kill units (PP1/PP2/PK1/PK2) inferred from recent games
- Confirmed and projected starting goalies, DailyFaceoff links

**Fantasy**
- Accounts (Better Auth, email and password), profiles with avatars, team names, abbreviations, mottos and logos
- Leagues with invite links, commissioner and member roles; the server checks that people change only their own profile, team, lineup and claims
- Per-league skater and goalie scoring, versioned by date once the season starts; a scoring sandbox page
- Configurable roster slots (C, LW, RW, D, UTIL, G, BN, IR) and team counts (2 to 20)
- Snake draft room: draft order, pick clock with autopick, pause and resume, commissioner picks
- Free agents, drops and rolling waivers with claims and waiver priority
- A My team tab in every league, with a Player stats view (same stat windows, league scoring) next to the lineup
- Projected final scores and win chances on the matchup page, scoreboard and league home, with expected points per player for the games left
- Games this week planner on each team: games per night, light nights, games lost to a full lineup, projected points left vs the opponent
- Daily lineups with per-game locks, Start Active Players, and Auto-set week (best lineup for each remaining day)
- Head-to-head seasons: Monday-to-Sunday scoring weeks, round-robin schedule, ties, bye or league median for odd team counts
- Team points per day from active slots only, using that day's scoring version; live matchup page and weekly scoreboard
- Standings with tiebreakers and team season logs
- Playoffs: seeding from standings, 2 to 8 team brackets, 1 or 2 weeks per round, third-place game, champion
- Trades: offers with drops, accept or reject, cancel, optional commissioner approval or veto, and a "who wins" comparison of projected rest-of-season points
- League activity log for every move

**Design and development**
- "Game night" design: sportsbook-style look with pill navigation and tabs, a league bar, a matchup hero and a mobile header; the `rink-lab-design` skill documents it
- Sandbox mode: a separate `nhl_sandbox` database with fake managers and leagues at every stage, an account switcher, and a toggle that lets opted-in visitors of the shared site use it (see OPERATIONS.md)

## Known gaps

| Gap | Why it matters |
| --- | --- |
| Trades are basic | Offers, accept or reject, cancel and commissioner approval work; counter-offers, league votes, a review period and pick trades don't yet |
| No expected goals (xG) | The one scoring stat still not loaded (`NOT_TRACKED_YET`). MoneyPuck needs permission; we can build our own model from shot location and type |
| No public hosting | The live site runs on Mig's Mac through ngrok; it goes down when the Mac sleeps |
| Not on GitHub | No off-machine backup; CI and the nightly ingest workflow can't run (no remote set, and the `gh` login expired) |
| Refresh is manual | Auto-refresh exists but is off by choice, and the Mac isn't always on. Matchup scores update only after `pnpm ingest today`. Planned later with an always-on server (item 14) |
| No notifications | Nobody hears about a waiver result, a matchup result, a trade offer or their draft turn |
| No password reset or invite emails | Someone who forgets a password needs Mig's help |
| One format only | Points scoring, snake drafts and rolling waivers. No categories, auction drafts, FAAB or keepers yet |

## Plan

Order follows what unblocks a league actually playing a season, then what makes it better than the big apps.
Items marked done keep their numbers so earlier references still work.

### Now: make what exists safe and kept
1. ~~Deploy the ownership fix to the live server.~~ Done.
2. Put the repository on GitHub (private) so code is backed up and CI runs.

### Next: the core fantasy loop
3. ~~Load the missing scoring stats (PPA, PPP, SHG, SHP, GWG, FOW, FOL) and backfill the season.~~ Done.
4. ~~Daily lineups with per-game locks.~~ Done, plus Auto-set week.
5. ~~Fantasy points per team per day from that day's scoring version.~~ Done.
6. ~~Head-to-head matchups, live matchup page, standings, tiebreakers.~~ Done.

### Then: go public and keep it running
7. Host on Vercel + Neon, with scheduled jobs for ingest, waivers and week finalizing.
8. Email for password reset and league invites.

### Then: the rest of the big-app feature set
9. Trades: offers, accept and reject, and commissioner veto are built. Still to do: counter-offers, a league vote, a review period and pick trades.
10. ~~Playoffs: bracket settings, seeding from standings.~~ Done (third-place game included; a full consolation bracket is still open).
11. More formats: categories (rotisserie and H2H categories), auction drafts, FAAB waivers, keeper and dynasty leagues.
12. Notifications (email, then push) and a league chat or message board.
13. Commissioner tools: undo a move, edit rosters, force a lineup, lock settings.

### Later: automatic data refreshes
14. Refresh data automatically on an always-on server, much more often during games (for example every
    1 to 2 minutes while games are live, hourly otherwise, plus the nightly full sync). This needs a server
    that is always on, since Mig's Mac isn't. Hosting (item 7) or a small always-on machine comes first;
    until then refresh stays manual (`pnpm ingest today`). It also makes the live matchup page update on its own during games.

### Beyond the big apps
15. Our own expected-goals model (shot distance, angle, type, rebounds, rush) and xG-based scoring and rankings.
16. Custom stat formulas and player comparison; projections and start/sit advice driven by deployment, units and goalie starts.
17. Phone app with Expo, using the same packages and JSON API.

### User experience improvements (Mig's suggestions, 2026-11-26)
What Mig likes and wants kept: the kinds of stats already shown, and the PP1/PP2 filter on the Players page.

18. **Done: player page tabs.** Replace the one long scrolling page with tabs, like the fantasy apps: Overview,
    Stats (one row per season, like the NHL site), Game log, and more as needed. Keep every current stat.
    MoneyPuck's site is a good source of ideas for more stats to show (using their data still needs their permission).
19. **Done except league-wide availability: more Players filters.** Pick the stat window: past seasons, season average, last 30 days, last 15 days.
    Show who is available on a chosen day. Later, switch between available players only and every player in the league
    (the league's own Players page already does; the main Players page doesn't know your league yet).
20. **Lineups on our site.** Show each team's line combinations directly instead of linking out to DailyFaceoff.
    Nice to have, not urgent.
21. **News tab.** Player and team news on the site. Needs a news source we're allowed to use, so the first step is
    finding one and checking its terms.
22. **Done: a "My team" entry in the navigation.** Go straight to your own team (lineup and roster) instead of going
    through the league home page. League standings get their own place, so the same information isn't shown
    twice in two different ways.
23. **Done: stats on the team page for start/bench decisions.** Show players' stats on your team page with the same
    filters as the Players page (stat window, past seasons, averages, units), so you can compare players while
    setting the lineup.

## Waiting on someone else

- **MoneyPuck**: permission needed before using their data. Until then, build our own xG (item 15).
- **GitHub**: Mig needs to log in again with `gh auth login`.
- **Hosting**: Mig's go-ahead and accounts for Vercel and Neon.
- **Automatic refreshes**: an always-on server, which Mig will set up later.
