/** Daily lineup use cases. Locks are checked here, on the server, for every save. */
import { fantasyTeams, gameClock, games, leagueMembers, leagues, leagueWeeks, lineupEntries, matchups, playerInjuries, players, rosterEntries, teams as nhlTeams } from "@nhl/db";
import { rankedPlayerPool } from "./draftService";
import { positionMap } from "./eligibilityService";
import { and, desc, eq, gte, inArray, isNull, lt, lte, or, sql } from "drizzle-orm";
import { LeagueError } from "./errors";
import { clockLabel, shareLeft } from "./liveGame";
import { assertLocksKept, isActiveSlot, optimizeDay, resolveLineup, startActive, validateLineup, type Assignment, type LineupPlayer } from "./lineup";
import { irSlotEligible } from "./injuries";
import { planWeek } from "./planner";
import { addDaysIso, mondayOf } from "./schedule";
import { readSettings, type RosterSlot } from "./settings";
import type { AnyDb } from "./service";

type Tx = Parameters<Parameters<AnyDb["transaction"]>[0]>[0];
type Q = AnyDb | Tx;

/** Today's date on the NHL's calendar (Eastern time), which is how game dates are stored. */
export function nhlToday(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** Players on the team at any point during `day` (Eastern), in the order they joined. */
async function rosterOn(db: Q, teamId: string, day: string) {
  const dayStart = new Date(`${day}T05:00:00Z`); // midnight Eastern (standard time; close enough for a roster cut-off)
  const dayEnd = new Date(`${addDaysIso(day, 1)}T05:00:00Z`);
  return db
    .select({
      playerId: players.id,
      name: sql<string>`${players.firstName} || ' ' || ${players.lastName}`,
      position: players.position,
      sweaterNumber: players.sweaterNumber,
      nhlTeamId: players.currentTeamId,
      nhlTeam: nhlTeams.abbrev,
      nhlLogo: nhlTeams.logoUrl,
      headshotUrl: players.headshotUrl,
    })
    .from(rosterEntries)
    .innerJoin(players, eq(players.id, rosterEntries.playerId))
    .leftJoin(nhlTeams, eq(nhlTeams.id, players.currentTeamId))
    .where(and(eq(rosterEntries.teamId, teamId), lt(rosterEntries.acquiredAt, dayEnd), or(isNull(rosterEntries.releasedAt), gte(rosterEntries.releasedAt, dayStart))))
    .orderBy(rosterEntries.acquiredAt, rosterEntries.id);
}

/** The saved lineup for `day`, or the latest saved day before it (carry-over). */
async function savedLineup(db: Q, teamId: string, day: string): Promise<Assignment[]> {
  const [latest] = await db
    .select({ day: lineupEntries.day })
    .from(lineupEntries)
    .where(and(eq(lineupEntries.teamId, teamId), lte(lineupEntries.day, day)))
    .orderBy(desc(lineupEntries.day))
    .limit(1);
  if (!latest) return [];
  const rows = await db.select().from(lineupEntries).where(and(eq(lineupEntries.teamId, teamId), eq(lineupEntries.day, latest.day)));
  return rows.map((r) => ({ playerId: r.playerId, slot: r.slot as RosterSlot }));
}

/** NHL games on `day` keyed by NHL team id: opponent, start time, whether it has started, and the clock while live. */
async function gamesOn(db: Q, day: string, now: Date) {
  const rows = await db
    .select({
      id: games.id,
      gameType: games.gameType,
      home: games.homeTeamId,
      away: games.awayTeamId,
      start: games.startTimeUtc,
      state: games.state,
      homeScore: games.homeScore,
      awayScore: games.awayScore,
      period: gameClock.period,
      periodType: gameClock.periodType,
      clock: gameClock.clock,
      secondsRemaining: gameClock.secondsRemaining,
      inIntermission: gameClock.inIntermission,
    })
    .from(games)
    .leftJoin(gameClock, eq(gameClock.gameId, games.id))
    .where(and(eq(games.gameDate, day), inArray(games.gameType, [2, 3])));
  const abbrevs = new Map((await db.select({ id: nhlTeams.id, abbrev: nhlTeams.abbrev }).from(nhlTeams)).map((t) => [t.id, t.abbrev]));
  const byTeam = new Map<number, LineupGame>();
  for (const g of rows) {
    const started = !["FUT", "PRE"].includes(g.state) || (!!g.start && g.start.getTime() <= now.getTime());
    const final = g.state === "OFF" || g.state === "FINAL";
    const score = g.homeScore != null && g.awayScore != null && started ? `${g.awayScore}-${g.homeScore}` : null;
    const c = g.period == null ? null : { period: g.period, periodType: g.periodType, clock: g.clock, secondsRemaining: g.secondsRemaining, inIntermission: !!g.inIntermission };
    const live = started && !final && ["LIVE", "CRIT"].includes(g.state);
    const base = { gameId: g.id, start: g.start?.toISOString() ?? null, started, state: g.state, score };
    const extra = {
      /** "2nd 12:34" while the game is on (from the live watcher), otherwise null. */
      clock: live ? clockLabel(c, g.gameType) : null,
      /** Share of the game still to play: 1 before it starts, 0 once over. */
      left: !started ? 1 : final ? 0 : shareLeft(c),
      /** "OT" or "SO" when a finished game went past regulation. */
      ended: final && c && c.period != null && c.period > 3 ? ((c.periodType === "SO" ? "SO" : "OT") as "OT" | "SO") : null,
    };
    byTeam.set(g.home, { ...base, opponent: abbrevs.get(g.away) ?? "?", home: true, ...extra });
    byTeam.set(g.away, { ...base, opponent: abbrevs.get(g.home) ?? "?", home: false, ...extra });
  }
  return byTeam;
}

export interface LineupGame {
  gameId: number;
  opponent: string;
  home: boolean;
  start: string | null;
  started: boolean;
  state: string;
  score: string | null;
  clock: string | null;
  left: number;
  ended: "OT" | "SO" | null;
}

async function teamContext(db: Q, teamId: string, userId: string) {
  const [team] = await db.select().from(fantasyTeams).where(eq(fantasyTeams.id, teamId));
  if (!team) throw new LeagueError("not_found", "Team not found.");
  const [m] = await db.select({ role: leagueMembers.role }).from(leagueMembers).where(and(eq(leagueMembers.leagueId, team.leagueId), eq(leagueMembers.userId, userId)));
  if (!m) throw new LeagueError("not_found", "Team not found.");
  const [l] = await db.select().from(leagues).where(eq(leagues.id, team.leagueId));
  return { team, league: { ...l!, settings: readSettings(l!.settings) }, own: team.managerUserId === userId };
}

/** Everything the lineup page needs for one team and day. Shared with scoring (step 4). */
/** @param elig fantasy eligibility from positionMap (read outside any transaction) */
export async function lineupFor(db: Q, teamId: string, day: string, slots: ReturnType<typeof readSettings>["roster"], now: Date, elig: Map<number, string>) {
  const roster = (await rosterOn(db, teamId, day)).map((p) => (elig.has(p.playerId) ? { ...p, position: elig.get(p.playerId)! } : p));
  // IR slot rule: from today on, only players the injury report lists as IR or out (past days keep what was set).
  const reports = roster.length
    ? await db.select({ playerId: playerInjuries.playerId, status: playerInjuries.status }).from(playerInjuries).where(inArray(playerInjuries.playerId, roster.map((p) => p.playerId)))
    : [];
  const irEligible = new Set(reports.filter((r) => irSlotEligible(r.status)).map((r) => r.playerId));
  const enforceIr = day >= nhlToday(now);
  const irOk = (id: number) => !enforceIr || irEligible.has(id);
  const assignments = resolveLineup(roster as LineupPlayer[], await savedLineup(db, teamId, day), slots, irOk);
  const gameByTeam = await gamesOn(db, day, now);
  const today = nhlToday(now);
  const rows = roster.map((p) => {
    const game = p.nhlTeamId ? gameByTeam.get(p.nhlTeamId) ?? null : null;
    const locked = day < today || (day === today && !!game?.started);
    return { ...p, slot: assignments.find((a) => a.playerId === p.playerId)!.slot, game, locked, irEligible: irOk(p.playerId) };
  });
  return { roster, assignments, rows, irOk };
}

export async function getLineup(db: AnyDb, teamId: string, userId: string, day?: string, now = new Date()) {
  const { team, league, own } = await teamContext(db, teamId, userId);
  const d = day && /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : nhlToday(now);
  const { rows } = await lineupFor(db, teamId, d, league.settings.roster, now, await positionMap(db));
  const today = nhlToday(now);
  return {
    team: { id: team.id, name: team.name, leagueId: team.leagueId },
    day: d,
    today,
    slots: league.settings.roster,
    editable: own && d >= today && league.status !== "setup",
    players: rows.map((r) => ({ ...r, active: isActiveSlot(r.slot) })),
  };
}
export type LineupView = Awaited<ReturnType<typeof getLineup>>;

async function writeDay(tx: Tx, leagueId: string, teamId: string, day: string, next: Assignment[]) {
  await tx.delete(lineupEntries).where(and(eq(lineupEntries.teamId, teamId), eq(lineupEntries.day, day)));
  if (next.length) await tx.insert(lineupEntries).values(next.map((a) => ({ leagueId, teamId, day, playerId: a.playerId, slot: a.slot })));
}

/** Saves a full lineup for one day. Only the team's manager, only today or later, locked players unchanged. */
export async function saveLineup(db: AnyDb, teamId: string, userId: string, day: string, next: Assignment[], now = new Date()) {
  const { league, own } = await teamContext(db, teamId, userId);
  if (!own) throw new LeagueError("forbidden", "You can only set your own lineup.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day < nhlToday(now)) throw new LeagueError("invalid_input", "Past days are locked.");
  const elig = await positionMap(db);
  await db.transaction(async (tx) => {
    const { roster, assignments, rows, irOk } = await lineupFor(tx, teamId, day, league.settings.roster, now, elig);
    validateLineup(roster as LineupPlayer[], next, league.settings.roster, irOk, assignments);
    assertLocksKept(assignments, next, new Set(rows.filter((r) => r.locked).map((r) => r.playerId)));
    await writeDay(tx, league.id, teamId, day, next);
  });
}

/** Fills open active slots with bench players who play that day. Returns the new lineup. */
export async function startActivePlayers(db: AnyDb, teamId: string, userId: string, day: string, now = new Date()) {
  const { league, own } = await teamContext(db, teamId, userId);
  if (!own) throw new LeagueError("forbidden", "You can only set your own lineup.");
  if (day < nhlToday(now)) throw new LeagueError("invalid_input", "Past days are locked.");
  const ppg = new Map((await rankedPlayerPool(db, league.id, now)).map((p) => [p.playerId, p.fptsPerGame]));
  const elig = await positionMap(db);
  return db.transaction(async (tx) => {
    const { roster, assignments, rows, irOk } = await lineupFor(tx, teamId, day, league.settings.roster, now, elig);
    const plays = new Set(rows.filter((r) => r.game && !r.game.started).map((r) => r.playerId));
    const locked = new Set(rows.filter((r) => r.locked).map((r) => r.playerId));
    const next = startActive(roster as LineupPlayer[], assignments, league.settings.roster, plays, locked, (id) => ppg.get(id) ?? 0);
    validateLineup(roster as LineupPlayer[], next, league.settings.roster, irOk, assignments);
    await writeDay(tx, league.id, teamId, day, next);
    return next;
  });
}

/**
 * Auto lineup: sets the best lineup for every remaining day of the scoring week that contains `day`
 * (from today on), starting the players with games, best season points-per-game first. Locked players
 * never move. Returns the days that were set.
 */
export async function autoSetWeek(db: AnyDb, teamId: string, userId: string, day: string, now = new Date()) {
  const { league, own } = await teamContext(db, teamId, userId);
  if (!own) throw new LeagueError("forbidden", "You can only set your own lineup.");
  const today = nhlToday(now);
  const from = day > today ? day : today;
  const [w] = await db
    .select({ end: leagueWeeks.end })
    .from(leagueWeeks)
    .where(and(eq(leagueWeeks.leagueId, league.id), lte(leagueWeeks.start, from), gte(leagueWeeks.end, from)));
  const to = w?.end ?? addDaysIso(from, 6);
  const pool = await rankedPlayerPool(db, league.id, now);
  const ppg = new Map(pool.map((p) => [p.playerId, p.fptsPerGame]));
  const days: string[] = [];
  const elig = await positionMap(db);
  await db.transaction(async (tx) => {
    for (let d = from; d <= to; d = addDaysIso(d, 1)) {
      const { roster, assignments, rows, irOk } = await lineupFor(tx, teamId, d, league.settings.roster, now, elig);
      const plays = new Set(rows.filter((r) => r.game && !r.game.started).map((r) => r.playerId));
      const locked = new Set(rows.filter((r) => r.locked).map((r) => r.playerId));
      const next = optimizeDay(roster as LineupPlayer[], assignments, league.settings.roster, plays, locked, (id) => ppg.get(id) ?? 0, irOk);
      validateLineup(roster as LineupPlayer[], next, league.settings.roster, irOk, assignments);
      await writeDay(tx, league.id, teamId, d, next);
      days.push(d);
    }
  });
  return { days };
}

/**
 * Games-left planner for the scoring week containing today: each rostered player's games per day,
 * light nights, how many games the lineup slots can actually start, and the projected points for
 * this team and its opponent (fantasy points per game times usable starts). Any league member can see it.
 */
export async function weekPlanner(db: AnyDb, teamId: string, userId: string, now = new Date()) {
  const { team, league } = await teamContext(db, teamId, userId);
  const today = nhlToday(now);
  const [w] = await db
    .select()
    .from(leagueWeeks)
    .where(and(eq(leagueWeeks.leagueId, league.id), lte(leagueWeeks.start, today), gte(leagueWeeks.end, today)));
  const start = w?.start ?? mondayOf(today);
  const end = w?.end ?? addDaysIso(start, 6);
  const days: string[] = [];
  for (let d = start; d <= end; d = addDaysIso(d, 1)) days.push(d);

  const gameRows = await db
    .select({ day: games.gameDate, home: games.homeTeamId, away: games.awayTeamId })
    .from(games)
    .where(and(gte(games.gameDate, start), lte(games.gameDate, end), inArray(games.gameType, [2, 3])));
  const teamsPlaying = new Map<string, Set<number>>();
  for (const g of gameRows) {
    const set = teamsPlaying.get(String(g.day)) ?? new Set<number>();
    set.add(g.home).add(g.away);
    teamsPlaying.set(String(g.day), set);
  }
  const abbrevs = new Map((await db.select({ id: nhlTeams.id, abbrev: nhlTeams.abbrev }).from(nhlTeams)).map((t) => [t.id, t.abbrev]));
  const opponents = new Map<string, Map<number, string>>();
  for (const g of gameRows) {
    const m = opponents.get(String(g.day)) ?? new Map<number, string>();
    m.set(g.home, `vs ${abbrevs.get(g.away) ?? "?"}`).set(g.away, `at ${abbrevs.get(g.home) ?? "?"}`);
    opponents.set(String(g.day), m);
  }

  const pool = await rankedPlayerPool(db, league.id, now);
  const ppg = new Map(pool.map((p) => [p.playerId, p.fptsPerGame]));
  const value = (id: number) => ppg.get(id) ?? 0;

  const planFor = async (id: string) => {
    const { rows } = await lineupFor(db, id, today, league.settings.roster, now, await positionMap(db));
    const roster = rows.map((r) => ({ playerId: r.playerId, position: r.position, nhlTeamId: r.nhlTeamId, slot: r.slot }));
    const plan = planWeek({ days, today, roster, slots: league.settings.roster, teamsPlaying, value });
    return { rows, plan };
  };

  const mine = await planFor(team.id);
  const week = w ? { week: w.week, kind: w.kind, start, end } : { week: null, kind: null, start, end };
  let opponent: { id: string; name: string; totals: ReturnType<typeof planWeek>["totals"] } | null = null;
  if (w) {
    const [m] = await db
      .select()
      .from(matchups)
      .where(and(eq(matchups.leagueId, league.id), eq(matchups.week, w.week), or(eq(matchups.homeTeamId, team.id), eq(matchups.awayTeamId, team.id))));
    const oppId = m ? (m.homeTeamId === team.id ? m.awayTeamId : m.homeTeamId) : null;
    if (oppId) {
      const [o] = await db.select({ id: fantasyTeams.id, name: fantasyTeams.name }).from(fantasyTeams).where(eq(fantasyTeams.id, oppId));
      if (o) opponent = { ...o, totals: (await planFor(o.id)).plan.totals };
    }
  }

  return {
    team: { id: team.id, name: team.name },
    week,
    today,
    days: mine.plan.days.map((d) => ({ ...d, startSlots: Object.entries(league.settings.roster).filter(([s]) => isActiveSlot(s as RosterSlot)).reduce((n, [, c]) => n + c, 0) })),
    players: mine.rows.map((r) => ({
      playerId: r.playerId,
      name: r.name,
      position: r.position,
      nhlTeam: r.nhlTeam,
      nhlLogo: r.nhlLogo,
      headshotUrl: r.headshotUrl,
      slot: r.slot,
      fptsPerGame: value(r.playerId),
      gamesLeft: mine.plan.gamesLeft.get(r.playerId) ?? 0,
      /** Opponent label per day ("vs BOS"), null when no game. */
      schedule: days.map((d) => (r.nhlTeamId ? opponents.get(d)?.get(r.nhlTeamId) ?? null : null)),
    })),
    totals: mine.plan.totals,
    opponent,
  };
}
export type WeekPlannerView = Awaited<ReturnType<typeof weekPlanner>>;
