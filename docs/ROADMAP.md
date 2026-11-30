# Roadmap

Goal: a fantasy hockey app with everything ESPN and Yahoo offer, deeper stats than they show, and rules
each league can customize. Web first, phone app (Expo) later. Built one feature at a time.

Last updated: 2026-11-29 (live matchup scores).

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
- Live matchup scores (2026-11-29): a live watcher (`pnpm ingest live`) loads stats every minute while NHL games are on; lineups show the period and clock, win chances count only the rest of a game in progress, and pages refresh themselves during games
- Games this week planner on each team: games per night, light nights, games lost to a full lineup, projected points left vs the opponent
- Daily lineups with per-game locks, Start Active Players, and Auto-set week (best lineup for each remaining day)
- Head-to-head seasons: Monday-to-Sunday scoring weeks, round-robin schedule, ties, bye or league median for odd team counts
- Team points per day from active slots only, using that day's scoring version; live matchup page and weekly scoreboard
- Standings with tiebreakers and team season logs
- Playoffs: seeding from standings, 2 to 8 team brackets, 1 or 2 weeks per round, third-place game, champion
- Trades: offers with drops, accept or reject, cancel, optional commissioner approval or veto, and a "who wins" comparison of projected rest-of-season points
- League activity log for every move

**Design and development**
- "Card set" design (2026-11-28): white ice and ink, Big Shoulders + Archivo, matchup as centre ice, jersey chips, a Move popup for lineup moves and a player card hero; rules in docs/DESIGN.md
- Sandbox mode: a separate `nhl_sandbox` database with fake managers and leagues at every stage, an account switcher, and a toggle that lets opted-in visitors of the shared site use it (see OPERATIONS.md)

## Known gaps

| Gap | Why it matters |
| --- | --- |
| Trades are basic | Offers, accept or reject, cancel and commissioner approval work; counter-offers, league votes, a review period and pick trades don't yet |
| No expected goals (xG) | The one scoring stat still not loaded (`NOT_TRACKED_YET`). MoneyPuck needs permission; we can build our own model from shot location and type |
| No public hosting | The live site runs on Mig's Mac through ngrok; it goes down when the Mac sleeps. Deliberately after the feature work (Plan, "Later") |
| Not on GitHub | No off-machine backup; CI and the nightly ingest workflow can't run (no remote set, and the `gh` login expired) |
| Live scores need the Mac on | The live watcher runs on Mig's Mac next to the live server, so live scores stop when the Mac sleeps (so does the site). Moves to an always-on server with hosting (item 14) |
| No notifications | Nobody hears about a waiver result, a matchup result, a trade offer or their draft turn |
| No password reset or invite emails | Someone who forgets a password needs Mig's help |
| One format only | Points scoring, snake drafts and rolling waivers. No categories, auction drafts, FAAB or keepers yet |

## Plan

Reordered on 2026-11-28 after a look at what ESPN, Yahoo, Sleeper, Fantrax and the betting and DFS apps offer.
Mig's call: **make the web app do everything Mig wants before proper hosting.** Problems spotted while using the
app go on the issues list ([ISSUES.md](ISSUES.md)) and are fixed before new features.
Items keep their numbers so earlier references still work; done items are struck through.

### Now: features and polish (before hosting)
- **Issues first.** Every week: fix everything tagged Broken in [ISSUES.md](ISSUES.md), do a batch of Polish items,
  then continue with the next feature below.
2. Put the repository on GitHub (private). Not hosting, just an off-Mac backup and CI. About 10 minutes once
   `gh auth login` is done.
24. **Games-left planner.** The Games this week tab on the team page is built (games per night, light nights,
    games lost to a full lineup, projected points left). Still to do: a "games left this week" column on the free-agent
    and Players pages, and on the matchup page, with light nights flagged. In hockey this drives most pickups.
9. Trades: offers, accept and reject, commissioner veto and the "who wins" view are built. Still to do: counter-offers,
   a league vote, a review period and pick trades.
25. **Done: projected and live matchup scores.** Projected points for the week on the matchup page, and a win chance that
    updates as games are played (ESPN does this). Live updates during games come from the live watcher
    (`pnpm ingest live`, see OPERATIONS.md), which runs on the Mac next to the live server until item 14.
26. **Box scores in league points.** Each NHL game's box score with every player's fantasy points under the league's
    own scoring (Sleeper does this). The scoring engine already computes it.
13. Commissioner tools: undo a move, edit rosters, force a lineup, lock settings.

### Later: go public and keep it running (after the features above)
7. Host on an Oracle Cloud Always Free server (one ARM VM, Docker Compose; setup in `deploy/`). In progress: Mig creates the account.
8. Email for password reset and league invites.
12. Notifications (email, then push) and a league chat or message board. Include a weekly **waiver recap** posted
    to the league (item 27, as Sleeper does). Make the site installable on phones (home-screen icon and web push)
    rather than building a separate phone app (see item 17).
14. Refresh data automatically on an always-on server, much more often during games. The live watcher
    (`pnpm ingest live`) already does the in-game part on the Mac; this item moves it, and the nightly sync, to a server (for example every
    1 to 2 minutes while games are live, hourly otherwise, plus the nightly full sync). This needs a server
    that is always on, since Mig's Mac isn't. Hosting (item 7) or a small always-on machine comes first;
    until then refresh stays manual (`pnpm ingest today`). It also makes the live matchup page update on its own during games.

### More formats, only when a league needs them
10. ~~Playoffs: bracket settings, seeding from standings.~~ Done (third-place game included; a full consolation bracket is still open).
11. More formats: categories (rotisserie and H2H categories), FAAB waivers, keeper leagues, auction drafts, dynasty.
    Build only the one a real league is about to use, not all of them at once.

### Done: the core fantasy loop
1. ~~Deploy the ownership fix to the live server.~~ Done.
3. ~~Load the missing scoring stats (PPA, PPP, SHG, SHP, GWG, FOW, FOL) and backfill the season.~~ Done.
4. ~~Daily lineups with per-game locks.~~ Done, plus Auto-set week.
5. ~~Fantasy points per team per day from that day's scoring version.~~ Done.
6. ~~Head-to-head matchups, live matchup page, standings, tiebreakers.~~ Done.

### Parked: big builds that don't pay off yet
Revisit after the features above, or in the off-season.
15. Our own expected-goals model (shot distance, angle, type, rebounds, rush) and xG-based scoring and rankings.
    A large build that barely changes start/sit decisions. Wait for MoneyPuck's answer first.
16. Custom stat formulas and player comparison. The projections part moved to item 25.
17. Separate phone app with Expo. Item 12's installable site covers most of the benefit for far less work.
20. Our own line combinations (see the user experience list). Keep linking to DailyFaceoff.
- Betting-app ideas: most are about money or copying strangers' picks and don't suit a private league. One possible
  later side game: a free weekly over/under pick'em on player stats among league members.

### User experience improvements (Mig's suggestions, 2026-11-26)
What Mig likes and wants kept: the kinds of stats already shown, and the PP1/PP2 filter on the Players page.

18. **Done: player page tabs.** Replace the one long scrolling page with tabs, like the fantasy apps: Overview,
    Stats (one row per season, like the NHL site), Game log, and more as needed. Keep every current stat.
    MoneyPuck's site is a good source of ideas for more stats to show (using their data still needs their permission).
19. **Done except league-wide availability: more Players filters.** Pick the stat window: past seasons, season average, last 30 days, last 15 days.
    Show who is available on a chosen day. Later, switch between available players only and every player in the league
    (the league's own Players page already does; the main Players page doesn't know your league yet).
20. **Parked: lineups on our site.** Show each team's line combinations directly instead of linking out to DailyFaceoff.
    Nice to have, not urgent.
21. **Done (player news): news icon and popup.** A news icon beside every player with news in the last 30 days opens
    his recent RotoWire notes (via ESPN's public feed, credited in the popup); a red dot marks news you haven't opened.
    Like the injury report, this uses an unofficial feed for a private, non-commercial app: check the terms (or switch
    source) before the site is ever public. Team news and a full news tab are still open.
22. **Done: a "My team" entry in the navigation.** Go straight to your own team (lineup and roster) instead of going
    through the league home page. League standings get their own place, so the same information isn't shown
    twice in two different ways.
23. **Done: stats on the team page for start/bench decisions.** Show players' stats on your team page with the same
    filters as the Players page (stat window, past seasons, averages, units), so you can compare players while
    setting the lineup.

## Waiting on someone else

- **MoneyPuck**: permission needed before using their data. Until then, build our own xG (item 15).
- **GitHub**: Mig needs to log in again with `gh auth login`.
- **Hosting**: Mig creates the Oracle Cloud account and server (deploy/README.md, Part 1).
- **Automatic refreshes**: an always-on server, which Mig will set up later.
