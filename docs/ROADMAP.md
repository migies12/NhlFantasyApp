# Roadmap

Goal: a fantasy hockey app with everything ESPN and Yahoo offer, deeper stats than they show, and rules
each league can customize. Web first, phone app (Expo) later. Built one feature at a time.

Last updated: 2026-11-26.

## Built

**Stats**
- NHL API ingest: schedule, standings, rosters, play-by-play, shifts (with the HTML shift-report fallback), boxscores
- Skater explorer and goalie explorer with on-ice shot attempts and TOI by strength state
- Player pages (headshots, rolling charts, shot maps) and team pages
- Power-play and penalty-kill units (PP1/PP2/PK1/PK2) inferred from recent games
- Confirmed and projected starting goalies, DailyFaceoff links
- Hockey-themed design with NHL logos (dark-mode variants)

**Fantasy**
- Accounts (Better Auth, email and password), profiles with avatars, team names, abbreviations, mottos and logos
- Leagues with invite links, commissioner and member roles
- Per-league skater and goalie scoring, versioned by date once the season starts; a scoring sandbox page
- Configurable roster slots (C, LW, RW, D, UTIL, G, BN, IR) and team counts (2 to 20)
- Snake draft room: draft order, pick clock with autopick, pause and resume, commissioner picks; JSON API
- Free agents, drops and rolling waivers with claims and waiver priority
- League activity log for every move

**Pending deploy**: the ownership fix (`fix/own-data-only`) that stops members changing other people's profiles,
teams and claims. It is done and tested but not yet merged into `main` or the live server.

## Known gaps

| Gap | Why it matters |
| --- | --- |
| No daily lineups (start/sit), matchups, schedule or fantasy standings | Leagues can draft and add players but can't play a week against each other yet. This is the core fantasy loop |
| Power-play assists, short-handed and game-winning goals, faceoffs won/lost not loaded | They appear in the scoring editor but always score 0 (`NOT_TRACKED_YET` in `packages/stats/src/fantasy.ts`) |
| No expected goals (xG) | MoneyPuck needs permission; we can build our own model from shot location and type |
| No trades | Draft picks already track current and original owners, so picks can be traded too |
| No public hosting | The live site runs on Mig's Mac through ngrok; it goes down when the Mac sleeps |
| Not on GitHub | No off-machine backup; CI and the nightly ingest workflow can't run (the `gh` login expired) |
| Refresh is manual | Auto-refresh exists but is off by choice, and the Mac isn't always on. Planned later with an always-on server (item 14); waivers settle only when someone loads the league |
| No notifications | Nobody hears about a waiver result, a trade offer or their draft turn |

## Plan

Order follows what unblocks a league actually playing a season, then what makes it better than the big apps.

### Now: make what exists safe and kept
1. Deploy the ownership fix to the live server.
2. Put the repository on GitHub (private) so code is backed up and CI runs.

### Next: the core fantasy loop
3. Load the missing scoring stats (PPA, PPP, SHG, SHP, GWG, FOW, FOL) from boxscores and play-by-play, and backfill the season.
4. Daily lineups: assign rostered players to slots per day, lock at each game's start, bench and IR rules.
5. Fantasy points per team per day from the league's scoring version for that date (a read model built at ingest).
6. Head-to-head matchups: weekly schedule generation, live matchup page, standings, tiebreakers.

### Then: go public and keep it running
7. Host on Vercel + Neon, with scheduled jobs for ingest, waivers and lineup locks.
8. Email for password reset and league invites.

### Then: the rest of the big-app feature set
9. Trades: offers, counter-offers, accept and reject, commissioner veto or league vote, review period, pick trades.
10. Playoffs: bracket settings, seeding from standings, consolation.
11. More formats: categories (rotisserie and H2H categories), auction drafts, FAAB waivers, keeper and dynasty leagues.
12. Notifications (email, then push) and a league chat or message board.
13. Commissioner tools: undo a move, edit rosters, force a lineup, lock settings.

### Later: automatic data refreshes
14. Refresh data automatically on an always-on server, much more often during games (for example every
    1 to 2 minutes while games are live, hourly otherwise, plus the nightly full sync). This needs a server
    that is always on, since Mig's Mac isn't. Hosting (item 7) or a small always-on machine comes first;
    until then refresh stays manual (`pnpm ingest today`). It also makes live matchup scores possible.

### Beyond the big apps
15. Our own expected-goals model (shot distance, angle, type, rebounds, rush) and xG-based scoring and rankings.
16. Custom stat formulas and player comparison; projections and start/sit advice driven by deployment, units and goalie starts.
17. Phone app with Expo, using the same packages and JSON API.

### Site suggestions from Mig (2026-11-26)
What Mig likes and wants kept: the kinds of stats already shown, and the PP1/PP2 filter on the Players page.

18. **Player page tabs.** Replace the one long scrolling page with tabs, like the fantasy apps: Overview,
    Stats (one row per season, like the NHL site), Game log, and more as needed. Keep every current stat.
    MoneyPuck's site is a good source of ideas for more stats to show (using their data still needs their permission).
19. **More Players filters.** Pick the stat window: past seasons, season average, last 30 days, last 15 days.
    Show who is available on a chosen day. Later, switch between available players only and every player in the league.
20. **Lineups on our site.** Show each team's line combinations directly instead of linking out to DailyFaceoff.
    Nice to have, not urgent.
21. **News tab.** Player and team news on the site. Needs a news source we're allowed to use, so the first step is
    finding one and checking its terms.

## Waiting on someone else

- **MoneyPuck**: permission needed before using their data. Until then, build our own xG (item 15).
- **GitHub**: Mig needs to log in again with `gh auth login`.
- **Hosting**: Mig's go-ahead and accounts for Vercel and Neon.
- **Automatic refreshes**: an always-on server, which Mig will set up later.
