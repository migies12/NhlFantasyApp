/**
 * Head-to-head scoring: daily team points (cached in team_day_points), weekly matchup totals,
 * and finalizing weeks once every game in them is in.
 */
import { positionMap } from "./eligibilityService";
import { fantasyTeams, gameClock, games, leagueActivity, leagueMembers, leagues, leagueWeeks, matchups, playerGameOnIce, playerGameStats, teamDayPoints } from "@nhl/db";
import { fantasyPoints, pointsBreakdown, type ScoringRules, type StatLine } from "@nhl/stats";
import { and, asc, between, eq, gte, inArray, isNull, lte, max, sql } from "drizzle-orm";
import { LeagueError } from "./errors";
import { profilesFor } from "./profileService";
import { imageUrl } from "./profiles";
import { isActiveSlot } from "./lineup";
import { advancePlayoffs, bracketView } from "./playoffService";
import { addDaysIso, effectivePlayoffTeams } from "./schedule";
import { computeStandings, type FinalMatchup, type StandingRow } from "./standings";
import { lineupFor, nhlToday } from "./lineupService";
import { scoringForDate } from "./scoring";
import { rankedPlayerPool } from "./draftService";
import { projectMatchup, type PartialGame } from "./projection";
import { scoringHistory, type AnyDb } from "./service";
import { readSettings, type LeagueSettings, type RosterSlot } from "./settings";
import { goalieStatLine, skaterStatLine } from "./statLines";

export interface DayBreakdown {
  playerId: number;
  slot: RosterSlot;
  points: number;
  played: boolean;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** One player's game row as the scoring engine's stat line (goalies score only on goalie stats). */
function gameStatLine(s: typeof playerGameStats.$inferSelect, cf5v5: number): StatLine {
  return s.position === "G"
    ? goalieStatLine({
        wins: s.decision === "W" ? 1 : 0,
        losses: s.decision === "L" ? 1 : 0,
        otl: s.decision === "O" ? 1 : 0,
        saves: s.saves ?? 0,
        goalsAgainst: s.goalsAgainst ?? 0,
        shutouts: s.decision === "W" && (s.goalsAgainst ?? 0) === 0 ? 1 : 0,
      })
    : skaterStatLine({ ...s, cf5v5 });
}

/** Fantasy points for every rostered player of a team on one day, from that day's games. */
async function computeTeamDay(db: AnyDb, settings: LeagueSettings, rules: ScoringRules, teamId: string, day: string, now: Date) {
  const { rows } = await lineupFor(db, teamId, day, settings.roster, now, await positionMap(db));
  const ids = rows.map((r) => r.playerId);
  const stats = ids.length
    ? await db
        .select({ s: playerGameStats, cf5v5: sql<number>`coalesce(${playerGameOnIce.cf}, 0)` })
        .from(playerGameStats)
        .innerJoin(games, eq(games.id, playerGameStats.gameId))
        .leftJoin(playerGameOnIce, and(eq(playerGameOnIce.gameId, playerGameStats.gameId), eq(playerGameOnIce.playerId, playerGameStats.playerId), eq(playerGameOnIce.strength, "5v5")))
        .where(and(eq(games.gameDate, day), inArray(playerGameStats.playerId, ids)))
    : [];
  const breakdown: DayBreakdown[] = rows.map((r) => {
    const st = stats.find((x) => x.s.playerId === r.playerId);
    if (!st) return { playerId: r.playerId, slot: r.slot, points: 0, played: false };
    const s = st.s;
    const line = gameStatLine(s, Number(st.cf5v5));
    return { playerId: r.playerId, slot: r.slot, points: round2(fantasyPoints(line, rules)), played: s.toiSeconds > 0 };
  });
  const points = round2(breakdown.filter((b) => isActiveSlot(b.slot)).reduce((a, b) => a + b.points, 0));
  return { points, breakdown };
}

/**
 * Daily points for these teams over [from, to], recomputing stale days: missing, today or yesterday,
 * or older than the last reprocessing of that day's games.
 */
export async function teamDays(db: AnyDb, leagueId: string, teamIds: string[], from: string, to: string, now = new Date()) {
  const today = nhlToday(now);
  const last = to < today ? to : today;
  if (teamIds.length === 0 || from > last) return new Map<string, Map<string, { points: number; breakdown: DayBreakdown[] }>>();
  const [l] = await db.select().from(leagues).where(eq(leagues.id, leagueId));
  const settings = readSettings(l!.settings);
  const versions = await scoringHistory(db, leagueId);
  const cached = await db.select().from(teamDayPoints).where(and(inArray(teamDayPoints.teamId, teamIds), between(teamDayPoints.day, from, last)));
  const processed = new Map(
    (
      await db
        .select({ day: games.gameDate, at: max(games.processedAt) })
        .from(games)
        .where(between(games.gameDate, from, last))
        .groupBy(games.gameDate)
    ).map((r) => [r.day, r.at]),
  );
  const out = new Map<string, Map<string, { points: number; breakdown: DayBreakdown[] }>>();
  for (const teamId of teamIds) {
    const byDay = new Map<string, { points: number; breakdown: DayBreakdown[] }>();
    for (let d = from; d <= last; d = addDaysIso(d, 1)) {
      const c = cached.find((x) => x.teamId === teamId && x.day === d);
      const lastProcessed = processed.get(d);
      const stale = !c || d >= addDaysIso(today, -1) || (!!lastProcessed && lastProcessed > c.computedAt);
      if (!stale) {
        byDay.set(d, { points: c.points, breakdown: c.breakdown as DayBreakdown[] });
        continue;
      }
      const rules = scoringForDate(versions, d)?.rules ?? {};
      const v = await computeTeamDay(db, settings, rules, teamId, d, now);
      await db
        .insert(teamDayPoints)
        .values({ leagueId, teamId, day: d, points: v.points, breakdown: v.breakdown, computedAt: new Date() })
        .onConflictDoUpdate({ target: [teamDayPoints.teamId, teamDayPoints.day], set: { points: v.points, breakdown: v.breakdown, computedAt: new Date() } });
      byDay.set(d, v);
    }
    out.set(teamId, byDay);
  }
  return out;
}

/**
 * How one player's fantasy points on one day add up under the league's scoring for that day:
 * each scored stat with count × points. Games in progress count what has happened so far,
 * the same way the lineup and matchup totals do.
 */
export async function playerDayPoints(db: AnyDb, leagueId: string, userId: string, playerId: number, day: string) {
  await requireMember(db, leagueId, userId);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new LeagueError("invalid_input", "Day must look like YYYY-MM-DD.");
  const rules = scoringForDate(await scoringHistory(db, leagueId), day)?.rules ?? {};
  const [st] = await db
    .select({ s: playerGameStats, state: games.state, cf5v5: sql<number>`coalesce(${playerGameOnIce.cf}, 0)` })
    .from(playerGameStats)
    .innerJoin(games, eq(games.id, playerGameStats.gameId))
    .leftJoin(playerGameOnIce, and(eq(playerGameOnIce.gameId, playerGameStats.gameId), eq(playerGameOnIce.playerId, playerGameStats.playerId), eq(playerGameOnIce.strength, "5v5")))
    .where(and(eq(games.gameDate, day), eq(playerGameStats.playerId, playerId)));
  if (!st) return { playerId, day, played: false, live: false, items: [], total: 0 };
  const { items, total } = pointsBreakdown(gameStatLine(st.s, Number(st.cf5v5)), rules);
  return { playerId, day, played: st.s.toiSeconds > 0, live: ["LIVE", "CRIT"].includes(st.state), items, total };
}
export type PlayerDayPoints = Awaited<ReturnType<typeof playerDayPoints>>;

const sumDays = (m: Map<string, { points: number }> | undefined) => round2([...(m?.values() ?? [])].reduce((a, b) => a + b.points, 0));

/**
 * Games still to play this week from active slots, per player, using each day's saved lineup (or the
 * carried-over one): one entry per game with the share still to play (1 for a game not started yet,
 * the rest of a game in progress, from the live clock).
 */
async function remainingGames(db: AnyDb, teamId: string, w: { start: string; end: string }, settings: LeagueSettings, today: string, now: Date) {
  const perPlayer = new Map<number, number[]>();
  for (let x = today < w.start ? w.start : today; x <= w.end; x = addDaysIso(x, 1)) {
    const lu = await lineupFor(db, teamId, x, settings.roster, now, await positionMap(db));
    for (const r of lu.rows) {
      if (!isActiveSlot(r.slot) || !r.game || r.game.left <= 0) continue;
      perPlayer.set(r.playerId, [...(perPlayer.get(r.playerId) ?? []), r.game.left]);
    }
  }
  return perPlayer;
}

/** Players in an active slot whose NHL game is on right now. */
async function playingNow(db: AnyDb, teamId: string, settings: LeagueSettings, today: string, now: Date) {
  const lu = await lineupFor(db, teamId, today, settings.roster, now, await positionMap(db));
  return lu.rows.filter((r) => isActiveSlot(r.slot) && r.game?.started && ["LIVE", "CRIT"].includes(r.game.state)).length;
}

/** Whole games not started yet. */
const unstarted = (shares: number[] | undefined) => (shares ?? []).filter((x) => x >= 1).length;
const expected = (left: Map<number, number[]>, ppg: Map<number, number>): (number | PartialGame)[] =>
  [...left.entries()].flatMap(([id, shares]) => shares.map((share) => (share >= 1 ? ppg.get(id) ?? 0 : { ppg: ppg.get(id) ?? 0, share })));

/**
 * Whether NHL games are on right now and when the live watcher last read the score feed, so pages can
 * refresh themselves during games and say how fresh the scores are.
 */
export async function liveStatus(db: AnyDb, now = new Date()) {
  const today = nhlToday(now);
  const rows = await db
    .select({ state: games.state, start: games.startTimeUtc, updatedAt: gameClock.updatedAt })
    .from(games)
    .leftJoin(gameClock, eq(gameClock.gameId, games.id))
    .where(and(inArray(games.gameDate, [addDaysIso(today, -1), today]), inArray(games.gameType, [2, 3])));
  const live = rows.filter((g) => ["LIVE", "CRIT"].includes(g.state)).length;
  const later = rows.filter((g) => !["OFF", "FINAL", "PPD", "CNCL", "LIVE", "CRIT"].includes(g.state) && g.start && g.start.getTime() > now.getTime());
  const stamps = rows.map((g) => g.updatedAt?.getTime() ?? 0).filter((t) => t > 0);
  return {
    /** Games on the ice now. */
    live,
    /** Next puck drop still to come today, if any. */
    nextStart: later.length ? new Date(Math.min(...later.map((g) => g.start!.getTime()))).toISOString() : null,
    /** Last time the score feed was read for these games. */
    updatedAt: stamps.length ? new Date(Math.max(...stamps)).toISOString() : null,
  };
}
export type LiveStatus = Awaited<ReturnType<typeof liveStatus>>;

/** Points per game with this league's scoring, for projections. */
async function ppgMap(db: AnyDb, leagueId: string, now: Date) {
  return new Map((await rankedPlayerPool(db, leagueId, now)).map((p) => [p.playerId, p.fptsPerGame]));
}

/** Live week totals for every matchup of a week (also writes them onto the matchup rows). */
export async function weekScores(db: AnyDb, leagueId: string, week: number, now = new Date()) {
  const [w] = await db.select().from(leagueWeeks).where(and(eq(leagueWeeks.leagueId, leagueId), eq(leagueWeeks.week, week)));
  if (!w) return null;
  const ms = await db.select().from(matchups).where(and(eq(matchups.leagueId, leagueId), eq(matchups.week, week)));
  const teamIds = [...new Set(ms.flatMap((m) => [m.homeTeamId, m.awayTeamId].filter((x): x is string => !!x)))];
  const days = await teamDays(db, leagueId, teamIds, w.start, w.end, now);
  const totals = new Map(teamIds.map((t) => [t, sumDays(days.get(t))]));
  for (const m of ms) {
    if (m.finalizedAt) continue;
    await db
      .update(matchups)
      .set({ homePoints: totals.get(m.homeTeamId) ?? 0, awayPoints: m.awayTeamId ? totals.get(m.awayTeamId) ?? 0 : null })
      .where(eq(matchups.id, m.id));
  }
  return { week: w, days, totals };
}

/** Median of the week's team totals, for the team that plays the median in odd-sized leagues. */
const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};

/**
 * Marks weeks final once they have ended and every NHL game in them is processed:
 * stores totals, the winner or a tie. Safe to call on every page load.
 */
export async function finalizeDueWeeks(db: AnyDb, leagueId: string, now = new Date(), breakTie?: (a: string, b: string) => string) {
  const today = nhlToday(now);
  const due = await db
    .select()
    .from(leagueWeeks)
    .where(and(eq(leagueWeeks.leagueId, leagueId), isNull(leagueWeeks.finalizedAt), sql`${leagueWeeks.end} < ${today}`))
    .orderBy(asc(leagueWeeks.week));
  const [l] = await db.select().from(leagues).where(eq(leagues.id, leagueId));
  const h2h = readSettings(l?.settings).h2h;
  let done = 0;
  if (due.length && due[0]!.kind === "playoff") await advancePlayoffs(db, leagueId, await standingsFromDb(db, leagueId), now);
  for (const w of due) {
    const [pending] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(games)
      .where(and(gte(games.gameDate, w.start), lte(games.gameDate, w.end), inArray(games.gameType, [2, 3]), isNull(games.processedAt), sql`${games.state} <> 'PPD'`));
    if ((pending?.n ?? 0) > 0) break; // later weeks wait for this one
    const scored = await weekScores(db, leagueId, w.week, now);
    const ms = await db.select().from(matchups).where(and(eq(matchups.leagueId, leagueId), eq(matchups.week, w.week)));
    const med = median([...(scored?.totals.values() ?? [])]);
    // With ties off (and always in the playoffs), the team ranked higher before this week wins a tie.
    const before = breakTie ? null : await standingsFromDb(db, leagueId);
    const tieBreak = breakTie ?? ((a: string, b: string) => {
      const rank = (t: string) => before!.find((r) => r.teamId === t)?.rank ?? 99;
      return rank(a) <= rank(b) ? a : b;
    });
    await db.transaction(async (tx) => {
      for (const m of ms) {
        const home = m.homePoints ?? 0;
        const away = m.awayTeamId ? m.awayPoints ?? 0 : h2h.oddTeams === "median" ? med : null;
        let winner: string | null = null;
        let tie = false;
        if (away === null) winner = null; // bye: no result
        else if (home > away) winner = m.homeTeamId;
        else if (away > home) winner = m.awayTeamId; // null when the median "won"
        else if (m.awayTeamId && (!h2h.allowTies || m.kind !== "regular")) winner = tieBreak(m.homeTeamId, m.awayTeamId);
        else tie = true;
        await tx.update(matchups).set({ winnerTeamId: winner, isTie: tie, awayPoints: m.awayTeamId ? m.awayPoints : away, finalizedAt: now }).where(eq(matchups.id, m.id));
      }
      await tx.update(leagueWeeks).set({ finalizedAt: now }).where(and(eq(leagueWeeks.leagueId, leagueId), eq(leagueWeeks.week, w.week)));
      await tx.insert(leagueActivity).values({ leagueId, actorUserId: null, type: "season.week_final", payload: { week: w.week } });
    });
    done++;
    await advancePlayoffs(db, leagueId, await standingsFromDb(db, leagueId), now);
  }
  return done;
}

export async function teamsById(db: AnyDb, leagueId: string) {
  const rows = await db.select().from(fantasyTeams).where(eq(fantasyTeams.leagueId, leagueId));
  return new Map(rows.map((t) => [t.id, t]));
}

/* ----------------------------- read views ----------------------------- */


async function requireMember(db: AnyDb, leagueId: string, userId: string) {
  const [m] = await db.select({ role: leagueMembers.role }).from(leagueMembers).where(and(eq(leagueMembers.leagueId, leagueId), eq(leagueMembers.userId, userId)));
  if (!m) throw new LeagueError("not_found", "League not found.");
}

async function currentWeekNumber(db: AnyDb, leagueId: string, today: string) {
  const weeks = await db.select().from(leagueWeeks).where(eq(leagueWeeks.leagueId, leagueId)).orderBy(asc(leagueWeeks.week));
  return (weeks.find((w) => w.start <= today && today <= w.end) ?? weeks.find((w) => w.start > today) ?? weeks.at(-1))?.week ?? null;
}

/** All matchups of a week with live totals. */
export async function getScoreboard(db: AnyDb, leagueId: string, userId: string, week?: number, now = new Date()) {
  await requireMember(db, leagueId, userId);
  await finalizeDueWeeks(db, leagueId, now);
  const today = nhlToday(now);
  const wk = week ?? (await currentWeekNumber(db, leagueId, today));
  const allWeeks = await db.select().from(leagueWeeks).where(eq(leagueWeeks.leagueId, leagueId)).orderBy(asc(leagueWeeks.week));
  if (wk === null) return { week: null, weeks: [], matchups: [], today, live: null };
  await weekScores(db, leagueId, wk, now);
  const teams = await teamsById(db, leagueId);
  const ms = await db.select().from(matchups).where(and(eq(matchups.leagueId, leagueId), eq(matchups.week, wk)));
  const team = (id: string | null) => {
    const t = id ? teams.get(id) : null;
    return t ? { id: t.id, name: t.name, abbrev: t.abbrev, logoUrl: imageUrl(t.logoImageId), mine: t.managerUserId === userId } : null;
  };
  const w = allWeeks.find((x) => x.week === wk)!;
  // Projections only for weeks still in play.
  const proj = new Map<string, { projected: readonly [number, number]; winChance: number }>();
  const playing = new Map<string, number>();
  if (!w.finalizedAt && today <= w.end) {
    const [l] = await db.select().from(leagues).where(eq(leagues.id, leagueId));
    const settings = readSettings(l!.settings);
    const ppg = await ppgMap(db, leagueId, now);
    for (const m of ms) {
      if (m.finalizedAt || !m.awayTeamId) continue;
      const [a, b] = await Promise.all([remainingGames(db, m.homeTeamId, w, settings, today, now), remainingGames(db, m.awayTeamId, w, settings, today, now)]);
      if (today >= w.start) playing.set(m.id, (await playingNow(db, m.homeTeamId, settings, today, now)) + (await playingNow(db, m.awayTeamId, settings, today, now)));
      proj.set(m.id, projectMatchup({ current: m.homePoints ?? 0, remaining: expected(a, ppg) }, { current: m.awayPoints ?? 0, remaining: expected(b, ppg) }));
    }
  }
  return {
    today,
    live: await liveStatus(db, now),
    week: { week: w.week, start: w.start, end: w.end, kind: w.kind, final: !!w.finalizedAt },
    weeks: allWeeks.map((x) => ({ week: x.week, kind: x.kind })),
    matchups: ms.map((m) => ({
      id: m.id,
      home: team(m.homeTeamId),
      away: team(m.awayTeamId),
      homePoints: m.homePoints ?? 0,
      awayPoints: m.awayPoints,
      winnerTeamId: m.winnerTeamId,
      isTie: m.isTie,
      final: !!m.finalizedAt,
      kind: m.kind,
      /** Projected finals [home, away] and the home team's win chance, while the week is in play. */
      projection: proj.get(m.id) ?? null,
      /** Players in active slots (both teams) whose NHL game is on right now. */
      playingNow: playing.get(m.id) ?? 0,
    })),
  };
}
export type Scoreboard = Awaited<ReturnType<typeof getScoreboard>>;

/** One matchup: both lineups for a day, points per player that day and for the week, daily totals. */
export async function getMatchup(db: AnyDb, leagueId: string, matchupId: string, userId: string, day?: string, now = new Date()) {
  await requireMember(db, leagueId, userId);
  await finalizeDueWeeks(db, leagueId, now);
  const [m] = await db.select().from(matchups).where(and(eq(matchups.id, matchupId), eq(matchups.leagueId, leagueId)));
  if (!m) throw new LeagueError("not_found", "Matchup not found.");
  const scored = await weekScores(db, leagueId, m.week, now);
  const w = scored!.week;
  const today = nhlToday(now);
  const d = day && day >= w.start && day <= w.end ? day : today < w.start ? w.start : today > w.end ? w.end : today;
  const [l] = await db.select().from(leagues).where(eq(leagues.id, leagueId));
  const settings = readSettings(l!.settings);
  const teams = await teamsById(db, leagueId);
  const managers = await profilesFor(db, [...teams.values()].map((t) => t.managerUserId).filter((x): x is string => !!x));
  const [fresh] = await db.select().from(matchups).where(eq(matchups.id, matchupId));
  const ppg = await ppgMap(db, leagueId, now);

  const side = async (teamId: string | null) => {
    if (!teamId) return null;
    const t = teams.get(teamId)!;
    const byDay = scored!.days.get(teamId) ?? new Map();
    const { rows } = await lineupFor(db, teamId, d, settings.roster, now, await positionMap(db));
    const dayPts = byDay.get(d)?.breakdown ?? [];
    const weekPts = new Map<number, number>();
    for (const v of byDay.values()) for (const b of v.breakdown as DayBreakdown[]) if (isActiveSlot(b.slot)) weekPts.set(b.playerId, round2((weekPts.get(b.playerId) ?? 0) + b.points));
    const left = w.finalizedAt ? new Map<number, number[]>() : await remainingGames(db, teamId, w, settings, today, now);
    const gamesLeft = [...left.values()].reduce((a, b) => a + unstarted(b), 0);
    const mgr = t.managerUserId ? managers.get(t.managerUserId) ?? null : null;
    return {
      id: t.id,
      name: t.name,
      abbrev: t.abbrev,
      logoUrl: imageUrl(t.logoImageId),
      mine: t.managerUserId === userId,
      manager: mgr ? { name: mgr.name, imageUrl: mgr.imageUrl, accentColor: mgr.accentColor } : null,
      total: scored!.totals.get(teamId) ?? 0,
      gamesLeft,
      expectedLeft: expected(left, ppg),
      daily: [...byDay.entries()].map(([day_, v]) => ({ day: day_, points: v.points })),
      players: rows.map((r) => ({
        playerId: r.playerId,
        name: r.name,
        position: r.position,
        nhlTeam: r.nhlTeam,
        sweaterNumber: r.sweaterNumber,
        headshotUrl: r.headshotUrl,
        slot: r.slot,
        active: isActiveSlot(r.slot),
        game: r.game,
        dayPoints: dayPts.find((b: DayBreakdown) => b.playerId === r.playerId)?.points ?? null,
        weekPoints: weekPts.get(r.playerId) ?? 0,
        /** Games not started yet this week in an active slot, and the points expected from them plus the rest of a game in progress. */
        gamesLeft: unstarted(left.get(r.playerId)),
        projectedLeft: round2((left.get(r.playerId) ?? []).reduce((a, b) => a + b, 0) * (ppg.get(r.playerId) ?? 0)),
        fptsPerGame: ppg.get(r.playerId) ?? 0,
      })),
    };
  };

  const home = await side(m.homeTeamId);
  const away = await side(m.awayTeamId);
  const median = !m.awayTeamId ? fresh?.awayPoints ?? null : null;
  const projection =
    fresh?.finalizedAt || !home
      ? null
      : projectMatchup(
          { current: home.total, remaining: home.expectedLeft },
          { current: away ? away.total : median ?? 0, remaining: away ? away.expectedLeft : [] },
        );
  return {
    id: m.id,
    week: { week: w.week, start: w.start, end: w.end, kind: w.kind, final: !!w.finalizedAt },
    /** Projected finals [home, away] and the home team's win chance; null once final. */
    projection,
    day: d,
    today,
    live: await liveStatus(db, now),
    home,
    away,
    vsMedian: !m.awayTeamId && settings.h2h.oddTeams === "median",
    medianPoints: !m.awayTeamId ? fresh?.awayPoints ?? null : null,
    winnerTeamId: fresh?.winnerTeamId ?? null,
    isTie: fresh?.isTie ?? false,
    final: !!fresh?.finalizedAt,
  };
}
export type MatchupView = Awaited<ReturnType<typeof getMatchup>>;

/* ----------------------------- standings ----------------------------- */

async function finalRegularMatchups(db: AnyDb, leagueId: string): Promise<FinalMatchup[]> {
  const rows = await db
    .select()
    .from(matchups)
    .where(and(eq(matchups.leagueId, leagueId), eq(matchups.kind, "regular"), sql`${matchups.finalizedAt} is not null`));
  return rows.map((m) => ({
    week: m.week,
    homeTeamId: m.homeTeamId,
    awayTeamId: m.awayTeamId,
    homePoints: m.homePoints ?? 0,
    awayPoints: m.awayPoints,
    winnerTeamId: m.winnerTeamId,
    isTie: m.isTie,
  }));
}

export async function standingsFromDb(db: AnyDb, leagueId: string): Promise<StandingRow[]> {
  const teamIds = (await db.select({ id: fantasyTeams.id }).from(fantasyTeams).where(eq(fantasyTeams.leagueId, leagueId))).map((t) => t.id);
  return computeStandings(teamIds, await finalRegularMatchups(db, leagueId), leagueId);
}

/** Standings with team names, logos and managers. Settles any finished weeks first. */
export async function getStandings(db: AnyDb, leagueId: string, userId: string, now = new Date()) {
  await requireMember(db, leagueId, userId);
  await finalizeDueWeeks(db, leagueId, now);
  const rows = await standingsFromDb(db, leagueId);
  const teams = await teamsById(db, leagueId);
  const managers = await profilesFor(db, [...teams.values()].map((t) => t.managerUserId).filter((x): x is string => !!x));
  const [l] = await db.select().from(leagues).where(eq(leagues.id, leagueId));
  const h2h = readSettings(l?.settings).h2h;
  return {
    playoffTeams: effectivePlayoffTeams(h2h, teams.size),
    rows: rows.map((r) => {
      const t = teams.get(r.teamId)!;
      const mgr = t.managerUserId ? managers.get(t.managerUserId) ?? null : null;
      return { ...r, name: t.name, abbrev: t.abbrev, logoUrl: imageUrl(t.logoImageId), mine: t.managerUserId === userId, manager: mgr?.name ?? null, accentColor: mgr?.accentColor ?? null };
    }),
  };
}
export type StandingsView = Awaited<ReturnType<typeof getStandings>>;

/** A team's week-by-week results. */
export async function teamSeasonLog(db: AnyDb, leagueId: string, teamId: string, userId: string, now = new Date()) {
  await requireMember(db, leagueId, userId);
  await finalizeDueWeeks(db, leagueId, now);
  const teams = await teamsById(db, leagueId);
  const ms = await db
    .select()
    .from(matchups)
    .where(and(eq(matchups.leagueId, leagueId), sql`(${matchups.homeTeamId} = ${teamId} or ${matchups.awayTeamId} = ${teamId})`))
    .orderBy(asc(matchups.week));
  return ms.map((m) => {
    const home = m.homeTeamId === teamId;
    const oppId = home ? m.awayTeamId : m.homeTeamId;
    const opp = oppId ? teams.get(oppId) : null;
    const mine = home ? m.homePoints : m.awayPoints;
    const theirs = home ? m.awayPoints : m.homePoints;
    const result = !m.finalizedAt ? null : theirs === null ? "Bye" : m.isTie ? "T" : m.winnerTeamId === teamId ? "W" : "L";
    return { matchupId: m.id, week: m.week, kind: m.kind, opponent: opp ? { id: opp.id, name: opp.name } : null, points: mine, opponentPoints: theirs, result };
  });
}

/** The playoff bracket (empty rounds until the regular season ends). */
export async function getPlayoffs(db: AnyDb, leagueId: string, userId: string, now = new Date()) {
  await requireMember(db, leagueId, userId);
  await finalizeDueWeeks(db, leagueId, now);
  return bracketView(db, leagueId, await standingsFromDb(db, leagueId), userId);
}
export type PlayoffsView = Awaited<ReturnType<typeof getPlayoffs>>;
