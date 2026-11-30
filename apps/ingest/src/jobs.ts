import {
  clockToSeconds,
  fetchInjuries,
  fetchNews,
  fetchSeasonTotals,
  type InjuryReport,
  matchInjuries,
  seasonForDate,
  type BoxscoreGoalie,
  type BoxscoreSkater,
  parseShiftReport,
  type NhlClient,
  type PlayByPlayResponse,
  type ScheduleGame,
} from "@nhl/api";
import { events, gameClock, playerInjuries, playerNews, NEWS_DAYS, gameStarters, playerSeasonTotals, games, ingestRuns, playerGameOnIce, playerGameStats, players, rawApiResponses, shifts, teamUnits, teams } from "@nhl/db";
import { assignUnits, normalizePlayByPlay, onIceShotCounts, scoringPlayStats, specialTeamsUsage, toiByStrength, type GameEvent, type Shift } from "@nhl/stats";
import { and, desc, eq, inArray, isNotNull, isNull, lt, notInArray, or, sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { easternDate, isInPlay, LIVE_STATES } from "./live";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyDb = PgDatabase<PgQueryResultHKT, any>;

const FINAL_STATES = new Set(["FINAL", "OFF"]);
const name = (t: { commonName?: { default: string }; placeName?: { default: string }; abbrev: string }) =>
  [t.placeName?.default, t.commonName?.default].filter(Boolean).join(" ") || t.abbrev;

async function saveRaw(db: AnyDb, source: string, url: string, body: unknown, gameId?: number) {
  await db.insert(rawApiResponses).values({ source, url, body, gameId });
}

/** Insert in chunks to stay under Postgres' parameter limit. */
async function insertChunked<T>(rows: T[], size: number, fn: (chunk: T[]) => Promise<unknown>) {
  for (let i = 0; i < rows.length; i += size) await fn(rows.slice(i, i + size));
}

export async function upsertScheduleGames(db: AnyDb, list: ScheduleGame[]) {
  for (const g of list) {
    for (const t of [g.homeTeam, g.awayTeam]) {
      await db
        .insert(teams)
        .values({ id: t.id, abbrev: t.abbrev, name: name(t), logoUrl: t.logo })
        .onConflictDoUpdate({ target: teams.id, set: { abbrev: t.abbrev, logoUrl: t.logo } });
    }
    await db
      .insert(games)
      .values({
        id: g.id,
        season: g.season,
        gameType: g.gameType,
        gameDate: g.gameDate ?? g.startTimeUTC.slice(0, 10),
        startTimeUtc: new Date(g.startTimeUTC),
        state: g.gameState,
        homeTeamId: g.homeTeam.id,
        awayTeamId: g.awayTeam.id,
        homeScore: g.homeTeam.score,
        awayScore: g.awayTeam.score,
      })
      .onConflictDoUpdate({
        target: games.id,
        set: { state: g.gameState, homeScore: g.homeTeam.score, awayScore: g.awayTeam.score },
      });
  }
}

/** Pull the schedule week by week between two dates (inclusive). */
export async function syncSchedule(db: AnyDb, api: NhlClient, from: string, to: string) {
  let cursor: string | undefined = from;
  let count = 0;
  while (cursor && cursor <= to) {
    const res = await api.schedule(cursor);
    const days = res.gameWeek.filter((d) => d.date >= from && d.date <= to);
    const list = days.flatMap((d) => d.games.map((g) => ({ ...g, gameDate: d.date })));
    await upsertScheduleGames(db, list);
    count += list.length;
    const last = res.gameWeek.at(-1)?.date;
    cursor = res.nextStartDate ?? (last ? addDays(last, 1) : undefined);
  }
  return count;
}

export async function syncStandings(db: AnyDb, api: NhlClient) {
  const res = await api.standings("now");
  for (const s of res.standings) {
    await db
      .update(teams)
      .set({ name: s.teamName.default, conference: s.conferenceName, division: s.divisionName, logoUrl: s.teamLogo })
      .where(eq(teams.abbrev, s.teamAbbrev.default));
  }
}

export async function syncRosters(db: AnyDb, api: NhlClient) {
  const all = await db.select({ id: teams.id, abbrev: teams.abbrev }).from(teams);
  for (const t of all) {
    let roster;
    try {
      roster = await api.roster(t.abbrev, "current");
    } catch {
      continue; // defunct franchises etc.
    }
    for (const p of [...roster.forwards, ...roster.defensemen, ...roster.goalies]) {
      const row = {
        id: p.id,
        firstName: p.firstName.default,
        lastName: p.lastName.default,
        position: p.positionCode,
        shootsCatches: p.shootsCatches,
        birthDate: p.birthDate,
        birthCountry: p.birthCountry,
        heightIn: p.heightInInches,
        weightLb: p.weightInPounds,
        sweaterNumber: p.sweaterNumber,
        currentTeamId: t.id,
        headshotUrl: p.headshot,
      };
      await db
        .insert(players)
        .values(row)
        .onConflictDoUpdate({ target: players.id, set: { ...row, updatedAt: new Date() } });
    }
  }
}

/** Make sure everyone in the game exists in players (call-ups, traded/retired players). */
async function ensurePlayers(db: AnyDb, pbp: PlayByPlayResponse) {
  for (const r of pbp.rosterSpots ?? []) {
    await db
      .insert(players)
      .values({
        id: r.playerId,
        firstName: r.firstName.default,
        lastName: r.lastName.default,
        position: r.positionCode,
        sweaterNumber: r.sweaterNumber,
        currentTeamId: r.teamId,
      })
      .onConflictDoNothing();
  }
}

function skaterRow(gameId: number, teamId: number, s: BoxscoreSkater) {
  return {
    gameId,
    playerId: s.playerId,
    teamId,
    position: s.position,
    goals: s.goals ?? 0,
    assists: s.assists ?? 0,
    points: s.points ?? 0,
    plusMinus: s.plusMinus ?? 0,
    pim: s.pim ?? 0,
    hits: s.hits ?? 0,
    ppg: s.powerPlayGoals ?? 0,
    sog: s.sog ?? 0,
    blocks: s.blockedShots ?? 0,
    shifts: s.shifts ?? 0,
    giveaways: s.giveaways ?? 0,
    takeaways: s.takeaways ?? 0,
    toiSeconds: clockToSeconds(s.toi),
    faceoffPct: s.faceoffWinningPctg ?? null,
  };
}

function goalieRow(gameId: number, teamId: number, g: BoxscoreGoalie) {
  const [saves, shots] = (g.saveShotsAgainst ?? "").split("/").map(Number);
  return {
    gameId,
    playerId: g.playerId,
    teamId,
    position: "G",
    toiSeconds: clockToSeconds(g.toi),
    shotsAgainst: g.shotsAgainst ?? (Number.isFinite(shots) ? shots : null),
    saves: g.saves ?? (Number.isFinite(saves) ? saves : null),
    goalsAgainst: g.goalsAgainst ?? null,
    decision: g.decision ?? null,
    started: g.starter ?? null,
  };
}

/**
 * Shifts from the official HTML time-on-ice reports, for games where the shift-chart API is empty
 * (it was for ~100 games in Nov 2026). Players are matched by team + sweater number via the roster.
 */
export async function shiftsFromReports(api: NhlClient, pbp: PlayByPlayResponse): Promise<Shift[]> {
  const out: Shift[] = [];
  for (const [side, teamId] of [["home", pbp.homeTeam.id], ["away", pbp.awayTeam.id]] as const) {
    let html: string;
    try {
      html = await api.shiftReportHtml(pbp.id, side);
    } catch {
      return []; // report not published yet: leave the game without shifts rather than half of them
    }
    const bySweater = new Map(
      (pbp.rosterSpots ?? []).filter((r) => r.teamId === teamId && r.sweaterNumber != null).map((r) => [r.sweaterNumber!, r.playerId]),
    );
    for (const r of parseShiftReport(html)) {
      const playerId = bySweater.get(r.sweaterNumber);
      if (playerId == null) continue;
      out.push({
        gameId: pbp.id,
        playerId,
        teamId,
        start: (r.period - 1) * 1200 + clockToSeconds(r.startTime),
        end: (r.period - 1) * 1200 + clockToSeconds(r.endTime),
      });
    }
  }
  return out;
}

/**
 * Fetch boxscore, play-by-play and shifts for one finished game, store them,
 * and compute derived on-ice stats. Idempotent: re-running replaces the game's rows.
 *
 * With `live`, the game is still being played: its stats so far are written the same way so fantasy
 * points move during the game, but raw payloads aren't kept (it runs every minute), the slow HTML shift
 * fallback is skipped, and `processedAt` stays empty so the full pass runs again once the game is final.
 */
export async function processGame(db: AnyDb, api: NhlClient, gameId: number, opts: { live?: boolean } = {}) {
  const live = !!opts.live;
  const [box, pbp, shiftRes] = await Promise.all([api.boxscore(gameId), api.playByPlay(gameId), api.shifts(gameId)]);
  if (!live) {
    await saveRaw(db, "nhl-web", `boxscore/${gameId}`, box, gameId);
    await saveRaw(db, "nhl-web", `play-by-play/${gameId}`, pbp, gameId);
    await saveRaw(db, "nhl-stats", `shiftcharts/${gameId}`, shiftRes, gameId);
  }

  await upsertScheduleGames(db, [
    { id: pbp.id, season: pbp.season, gameType: pbp.gameType, gameDate: pbp.gameDate, startTimeUTC: `${pbp.gameDate}T00:00:00Z`, gameState: pbp.gameState, homeTeam: box.homeTeam, awayTeam: box.awayTeam },
  ]);
  await ensurePlayers(db, pbp);

  const evs = normalizePlayByPlay(pbp);
  let shiftSource = "shiftcharts";
  let sh: Shift[] = shiftRes.data
    .filter((r) => r.typeCode === 517)
    .map((r) => ({
      gameId,
      playerId: r.playerId,
      teamId: r.teamId,
      start: (r.period - 1) * 1200 + clockToSeconds(r.startTime),
      end: (r.period - 1) * 1200 + clockToSeconds(r.endTime),
    }));
  if (sh.length === 0 && !live) {
    sh = await shiftsFromReports(api, pbp);
    if (sh.length > 0) {
      shiftSource = "htmlreports";
      await saveRaw(db, "nhl-html", `shiftreports/${gameId}`, sh, gameId);
    }
  }
  const goalieIds = new Set(
    (pbp.rosterSpots ?? []).filter((r) => r.positionCode === "G").map((r) => r.playerId),
  );

  const homeId = pbp.homeTeam.id;
  const awayId = pbp.awayTeam.id;
  const statRows = box.playerByGameStats
    ? [
        ...[...box.playerByGameStats.homeTeam.forwards, ...box.playerByGameStats.homeTeam.defense].map((s) => skaterRow(gameId, homeId, s)),
        ...[...box.playerByGameStats.awayTeam.forwards, ...box.playerByGameStats.awayTeam.defense].map((s) => skaterRow(gameId, awayId, s)),
        ...box.playerByGameStats.homeTeam.goalies.map((g) => goalieRow(gameId, homeId, g)),
        ...box.playerByGameStats.awayTeam.goalies.map((g) => goalieRow(gameId, awayId, g)),
      ]
    : [];

  // Power-play/short-handed points, game winners and faceoffs come from play-by-play.
  const plays = scoringPlayStats(evs, homeId, awayId, pbp.gameType);
  for (const r of statRows) {
    if (r.position === "G") continue;
    const l = plays.get(r.playerId);
    if (l) Object.assign(r, { ppa: l.ppa, shg: l.shg, sha: l.sha, gwg: l.gwg, fow: l.fow, fol: l.fol });
  }

  // Derived on-ice stats, merged with TOI per strength.
  const onIce = new Map<string, typeof playerGameOnIce.$inferInsert>();
  for (const t of toiByStrength(sh, homeId, awayId, goalieIds)) {
    if (goalieIds.has(t.playerId)) continue;
    onIce.set(`${t.playerId}|${t.strength}`, { gameId, playerId: t.playerId, teamId: t.teamId, strength: t.strength, toiSeconds: t.seconds });
  }
  for (const c of onIceShotCounts(evs, sh, goalieIds)) {
    const key = `${c.playerId}|${c.strength}`;
    const prev = onIce.get(key) ?? { gameId, playerId: c.playerId, teamId: c.teamId, strength: c.strength, toiSeconds: 0 };
    onIce.set(key, { ...prev, cf: c.cf, ca: c.ca, ff: c.ff, fa: c.fa, sf: c.sf, sa: c.sa, gf: c.gf, ga: c.ga });
  }

  await db.transaction(async (tx) => {
    // The live watcher and a manual ingest may process the same game at once; take turns per game.
    await tx.execute(sql`select pg_advisory_xact_lock(${gameId})`);
    await tx.delete(events).where(eq(events.gameId, gameId));
    await tx.delete(shifts).where(eq(shifts.gameId, gameId));
    await tx.delete(playerGameStats).where(eq(playerGameStats.gameId, gameId));
    await tx.delete(playerGameOnIce).where(eq(playerGameOnIce.gameId, gameId));

    await insertChunked(evs, 500, (c) =>
      tx.insert(events).values(
        c.map((e) => ({
          gameId,
          eventId: e.eventId,
          period: e.period,
          t: e.t,
          type: e.type,
          rawType: e.rawType,
          teamId: e.teamId,
          homeSkaters: e.situation?.homeSkaters,
          awaySkaters: e.situation?.awaySkaters,
          homeGoalie: e.situation?.homeGoalie,
          awayGoalie: e.situation?.awayGoalie,
          x: e.x,
          y: e.y,
          shotDistance: e.shotDistance,
          shotAngle: e.shotAngle,
          shotType: e.shotType,
          playerId: e.playerId,
          secondaryPlayerIds: e.secondaryPlayerIds,
          goalieId: e.goalieId,
        })),
      ),
    );
    await insertChunked(sh, 1000, (c) => tx.insert(shifts).values(c).onConflictDoNothing());
    await insertChunked(statRows, 500, (c) => tx.insert(playerGameStats).values(c));
    await insertChunked([...onIce.values()], 500, (c) => tx.insert(playerGameOnIce).values(c));
    await tx
      .update(games)
      .set({ ...(live ? {} : { processedAt: new Date() }), state: pbp.gameState, homeScore: box.homeTeam.score, awayScore: box.awayTeam.score })
      .where(eq(games.id, gameId));
  });

  return { events: evs.length, shifts: sh.length, shiftSource, players: statRows.length };
}

/** Process every finished game that hasn't been processed yet. */
export async function processPendingGames(db: AnyDb, api: NhlClient, season?: number, log = console.log) {
  const pending = await db
    .select({ id: games.id })
    .from(games)
    .where(
      and(
        isNull(games.processedAt),
        inArray(games.state, [...FINAL_STATES]),
        season ? eq(games.season, season) : sql`true`,
      ),
    )
    .orderBy(games.gameDate);
  let ok = 0;
  const failed: { gameId: number; error: string }[] = [];
  for (const { id } of pending) {
    try {
      const r = await processGame(db, api, id);
      ok++;
      log(`game ${id}: ${r.events} events, ${r.shifts} shifts (${r.shiftSource}), ${r.players} player lines`);
    } catch (e) {
      // Postgres errors quote the whole query; keep the log readable.
      const msg = String((e as { cause?: unknown })?.cause ?? e).slice(0, 300);
      failed.push({ gameId: id, error: msg });
      log(`game ${id} failed: ${msg}`);
    }
  }
  return { ok, failed };
}

/**
 * One read of the NHL score feed for a game day: updates every game's state and score, and the period
 * and clock of games in progress (`game_clock`). Returns the day's games for pacing the next poll.
 */
export async function syncScores(db: AnyDb, api: NhlClient, date: string) {
  const res = await api.score(date);
  const list = res.games.map((g) => ({ ...g, gameDate: g.gameDate ?? date }));
  await upsertScheduleGames(db, list);
  for (const g of list) {
    if (!g.clock && !g.periodDescriptor) continue;
    const row = {
      period: g.periodDescriptor?.number ?? g.period ?? null,
      periodType: g.periodDescriptor?.periodType ?? null,
      clock: g.clock?.timeRemaining ?? null,
      secondsRemaining: g.clock?.secondsRemaining ?? null,
      inIntermission: !!g.clock?.inIntermission,
      updatedAt: new Date(),
    };
    await db.insert(gameClock).values({ gameId: g.id, ...row }).onConflictDoUpdate({ target: gameClock.gameId, set: row });
  }
  return list.map((g) => ({ id: g.id, state: g.gameState, start: g.startTimeUTC ? new Date(g.startTimeUTC) : null }));
}

/**
 * One pass of the live watcher: read the score feed for today (and yesterday while a late game is still
 * on), write stats so far for games in progress, and fully process games that just ended.
 */
export async function liveCycle(db: AnyDb, api: NhlClient, now: Date, log = console.log) {
  const today = easternDate(now);
  const yesterday = addDays(today, -1);
  const [unfinished] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(games)
    .where(and(eq(games.gameDate, yesterday), inArray(games.state, [...LIVE_STATES])));
  const days = (unfinished?.n ?? 0) > 0 ? [yesterday, today] : [today];
  const list = (await Promise.all(days.map((d) => syncScores(db, api, d)))).flat();
  let updated = 0;
  for (const g of list.filter((x) => isInPlay(x, now) && x.state !== "FUT" && x.state !== "PRE")) {
    try {
      await processGame(db, api, g.id, { live: true });
      updated++;
    } catch (e) {
      log(`live game ${g.id} failed: ${String((e as { cause?: unknown })?.cause ?? e).slice(0, 300)}`);
    }
  }
  const finished = await processPendingGames(db, api, undefined, log);
  if (finished.ok > 0) await syncStandings(db, api).catch((e) => log(`standings failed: ${String(e)}`));
  // Starting goalies are known once a game is under way; look them up until both are stored.
  const inPlay = list.filter((x) => LIVE_STATES.has(x.state)).map((x) => x.id);
  if (inPlay.length) {
    const known = await db.select({ gameId: gameStarters.gameId, n: sql<number>`count(*)::int` }).from(gameStarters).where(inArray(gameStarters.gameId, inPlay)).groupBy(gameStarters.gameId);
    if (inPlay.some((id) => (known.find((k) => k.gameId === id)?.n ?? 0) < 2)) await syncConfirmedStarters(db, api, today).catch(() => 0);
  }
  return { games: list, live: updated, finished: finished.ok, failed: finished.failed.length };
}

/**
 * Catch-up for the live watcher: re-reads the schedule for the past week and the next two, so games the
 * watcher missed (the Mac was asleep, a late game crossed midnight) get their final state, then fully
 * processes every finished game that hasn't been. Cheap: about three schedule requests plus the games.
 */
export async function catchUpGames(db: AnyDb, api: NhlClient, today: string, log = console.log) {
  const scheduled = await syncSchedule(db, api, addDays(today, -7), addDays(today, 14));
  const res = await processPendingGames(db, api, undefined, log);
  return { scheduled, ok: res.ok, failed: res.failed.length };
}

/** Jobs whose success counts as the day's full refresh (the manual `daily` too). */
const DAILY_JOBS = ["daily", "watcher:daily"];
/** Hours between full refreshes; with nothing on the ice it runs at most about twice a day. */
export const DAILY_EVERY_HOURS = 12;

/** When the last full refresh finished, from `ingest_runs`. */
export async function lastDailyRefresh(db: AnyDb) {
  const [r] = await db
    .select({ at: ingestRuns.finishedAt })
    .from(ingestRuns)
    .where(and(inArray(ingestRuns.job, DAILY_JOBS), eq(ingestRuns.ok, true)))
    .orderBy(desc(ingestRuns.finishedAt))
    .limit(1);
  return r?.at ?? null;
}

/**
 * Everything the site shows besides game stats: standings, rosters and player bios, PP/PK units, starting
 * goalies and this season's NHL totals (career tabs, Players page). Run by the watcher when no game is on.
 */
export async function dailyRefresh(db: AnyDb, api: NhlClient, now: Date, log = console.log) {
  return recordRun(db, "watcher:daily", async () => {
    const today = easternDate(now);
    const season = seasonForDate(now);
    await syncStandings(db, api);
    await syncRosters(db, api);
    const starters = await syncConfirmedStarters(db, api, today);
    const units = await syncSpecialTeams(db, season);
    const totals = await syncSeasonTotals(db, api, season, log);
    return { starters, units, totals };
  });
}

/** How many recent games define a team's current special-teams units. */
export const UNIT_GAMES = 5;

/**
 * Recompute every team's PP1/PP2/PK1/PK2 from shifts in its last UNIT_GAMES processed
 * regular-season games, and replace the team's rows in team_units.
 */
export async function syncSpecialTeams(db: AnyDb, season: number) {
  const allTeams = await db.select({ id: teams.id }).from(teams);
  let assigned = 0;
  for (const { id: teamId } of allTeams) {
    const recent = await db
      .select({ id: games.id, homeTeamId: games.homeTeamId, awayTeamId: games.awayTeamId })
      .from(games)
      .where(
        and(
          eq(games.season, season),
          eq(games.gameType, 2),
          isNotNull(games.processedAt),
          or(eq(games.homeTeamId, teamId), eq(games.awayTeamId, teamId)),
        ),
      )
      .orderBy(desc(games.gameDate))
      .limit(UNIT_GAMES);
    if (recent.length === 0) continue;
    const ids = recent.map((g) => g.id);
    const sh = await db.select().from(shifts).where(inArray(shifts.gameId, ids));
    if (sh.length === 0) continue;
    const lines = await db
      .select({ playerId: playerGameStats.playerId, position: playerGameStats.position })
      .from(playerGameStats)
      .where(inArray(playerGameStats.gameId, ids));
    const goalieIds = new Set(lines.filter((l) => l.position === "G").map((l) => l.playerId));
    const positions = new Map(lines.map((l) => [l.playerId, l.position]));
    const withShifts = recent
      .map((g) => ({ ...g, shifts: sh.filter((s) => s.gameId === g.id) }))
      .filter((g) => g.shifts.length > 0);
    const units = assignUnits(specialTeamsUsage(withShifts, teamId, goalieIds), positions);

    await db.transaction(async (tx) => {
      await tx.delete(teamUnits).where(eq(teamUnits.teamId, teamId));
      if (units.length)
        await tx.insert(teamUnits).values(
          units.map((u) => ({ teamId, playerId: u.playerId, kind: u.kind, unit: u.unit, secondsPerGame: u.secondsPerGame, games: withShifts.length })),
        );
    });
    assigned += units.length;
  }
  return assigned;
}

/**
 * Starting goalies for games that have begun but aren't final yet. The NHL boxscore
 * lists goalies (with a `starter` flag) only once a game is under way.
 */
export async function syncConfirmedStarters(db: AnyDb, api: NhlClient, today: string) {
  const live = await db
    .select({ id: games.id })
    .from(games)
    .where(
      and(
        inArray(games.gameDate, [addDays(today, -1), today]),
        notInArray(games.state, [...FINAL_STATES, "FUT"]),
        isNull(games.processedAt),
      ),
    );
  let found = 0;
  for (const { id } of live) {
    const box = await api.boxscore(id);
    const sides = box.playerByGameStats;
    if (!sides) continue;
    for (const [teamId, goalies] of [
      [box.homeTeam.id, sides.homeTeam.goalies],
      [box.awayTeam.id, sides.awayTeam.goalies],
    ] as const) {
      const starter = goalies.find((g) => g.starter);
      if (!starter) continue;
      await db.insert(players).values({ id: starter.playerId, firstName: "", lastName: starter.name.default, position: "G", currentTeamId: teamId }).onConflictDoNothing();
      await db.insert(gameStarters).values({ gameId: id, teamId, playerId: starter.playerId }).onConflictDoNothing();
      found++;
    }
  }
  return found;
}

export async function recordRun<T>(db: AnyDb, job: string, fn: () => Promise<T>): Promise<T> {
  const [run] = await db.insert(ingestRuns).values({ job }).returning({ id: ingestRuns.id });
  try {
    const result = await fn();
    await db.update(ingestRuns).set({ finishedAt: new Date(), ok: true, detail: result as object }).where(eq(ingestRuns.id, run!.id));
    return result;
  } catch (e) {
    await db.update(ingestRuns).set({ finishedAt: new Date(), ok: false, detail: { error: String(e) } }).where(eq(ingestRuns.id, run!.id));
    throw e;
  }
}

export function addDays(date: string, days: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Recomputes PPA, SHG, SHA, GWG and faceoffs for already-processed games from the stored events
 * (no NHL requests). Used once to backfill a season after these columns were added.
 */
export async function backfillScoringPlays(db: AnyDb, season: number, log = console.log) {
  const list = await db
    .select({ id: games.id, home: games.homeTeamId, away: games.awayTeamId, gameType: games.gameType })
    .from(games)
    .where(and(eq(games.season, season), isNotNull(games.processedAt)));
  let updated = 0;
  for (const g of list) {
    const rows = await db.select().from(events).where(eq(events.gameId, g.id));
    const evs = rows.map((e) => ({
      type: e.type as GameEvent["type"],
      period: e.period,
      t: e.t,
      eventId: e.eventId,
      teamId: e.teamId,
      playerId: e.playerId,
      secondaryPlayerIds: e.secondaryPlayerIds,
      situation:
        e.homeSkaters == null || e.awaySkaters == null
          ? null
          : { homeSkaters: e.homeSkaters, awaySkaters: e.awaySkaters, homeGoalie: e.homeGoalie ?? true, awayGoalie: e.awayGoalie ?? true },
    }));
    const plays = scoringPlayStats(evs, g.home, g.away, g.gameType);
    await db.transaction(async (tx) => {
      await tx.update(playerGameStats).set({ ppa: 0, shg: 0, sha: 0, gwg: 0, fow: 0, fol: 0 }).where(eq(playerGameStats.gameId, g.id));
      for (const [playerId, l] of plays) {
        await tx
          .update(playerGameStats)
          .set({ ppa: l.ppa, shg: l.shg, sha: l.sha, gwg: l.gwg, fow: l.fow, fol: l.fol })
          .where(and(eq(playerGameStats.gameId, g.id), eq(playerGameStats.playerId, playerId), sql`${playerGameStats.position} <> 'G'`));
      }
    });
    updated++;
    if (updated % 100 === 0) log(`${updated}/${list.length} games`);
  }
  return updated;
}

/**
 * Loads season totals for every player (regular season and playoffs) from the NHL stats API.
 * Replaces that season's rows, so it's safe to re-run. About 60 requests per season.
 */
export async function syncSeasonTotals(db: AnyDb, api: NhlClient, season: number, log = console.log) {
  let total = 0;
  for (const gameType of [2, 3]) {
    const rows = await fetchSeasonTotals(api, season, gameType);
    await db.transaction(async (tx) => {
      await tx.delete(playerSeasonTotals).where(and(eq(playerSeasonTotals.season, season), eq(playerSeasonTotals.gameType, gameType)));
      await insertChunked(rows, 500, (chunk) => tx.insert(playerSeasonTotals).values(chunk));
    });
    total += rows.length;
  }
  log(`${season}: ${total} player lines`);
  return total;
}

/**
 * A player we've never stored (long-term IR players aren't on "current" rosters and haven't played): find him
 * with the NHL's player search, then store his bio so later syncs match him directly. Null when nobody fits.
 */
async function findAndStorePlayer(db: AnyDb, api: NhlClient, r: Pick<InjuryReport, "name" | "lastName" | "team" | "position">, taken: Set<number>) {
  const found = await api.searchPlayers(r.name);
  const candidates = found.map((f) => {
    const [fn, ...ln] = f.name.split(" ");
    return { id: Number(f.playerId), firstName: fn ?? "", lastName: ln.join(" "), position: f.positionCode ?? "", team: f.teamAbbrev ?? null };
  });
  const hit = matchInjuries([r], candidates).matched[0];
  if (!hit || taken.has(hit.playerId)) return null;
  const p = await api.playerLanding(hit.playerId);
  const known = await db.select({ id: teams.id }).from(teams).where(eq(teams.id, p.currentTeamId ?? -1));
  const row = {
    id: p.playerId,
    firstName: p.firstName.default,
    lastName: p.lastName.default,
    position: p.position,
    shootsCatches: p.shootsCatches,
    birthDate: p.birthDate,
    birthCountry: p.birthCountry,
    heightIn: p.heightInInches,
    weightLb: p.weightInPounds,
    sweaterNumber: p.sweaterNumber,
    currentTeamId: known.length ? p.currentTeamId : null,
    headshotUrl: p.headshot,
  };
  await db.insert(players).values(row).onConflictDoUpdate({ target: players.id, set: { ...row, updatedAt: new Date() } });
  return p.playerId;
}

/**
 * Replace the injury report with the current one from ESPN (one request), matched to NHL player ids.
 * Players who recovered drop out. Unmatched names are returned so the log can show them.
 */
export async function syncInjuries(db: AnyDb, api: NhlClient, log = console.log) {
  const reports = await fetchInjuries(api);
  const list = await db
    .select({ id: players.id, firstName: players.firstName, lastName: players.lastName, position: players.position, team: teams.abbrev })
    .from(players)
    .leftJoin(teams, eq(teams.id, players.currentTeamId));
  // An empty feed is far more likely an outage than a league with nobody hurt: keep the last report.
  if (reports.length === 0) return { reports: 0, matched: 0, unmatched: [] as string[], added: 0 };
  const first = matchInjuries(reports, list);
  const matched = [...first.matched];
  const unmatched: typeof first.unmatched = [];
  // Players we've never stored (long-term IR players aren't on "current" rosters and haven't played):
  // find them with the NHL's player search, then store their bio so the next sync matches them directly.
  let added = 0;
  const taken = new Set(matched.map((m) => m.playerId));
  for (const r of first.unmatched) {
    try {
      const id = await findAndStorePlayer(db, api, r, taken);
      if (id == null) {
        unmatched.push(r);
        continue;
      }
      taken.add(id);
      matched.push({ playerId: id, report: r });
      added++;
    } catch (e) {
      log(`injuries: lookup for ${r.name} failed: ${String(e).slice(0, 200)}`);
      unmatched.push(r);
    }
  }
  await db.transaction(async (tx) => {
    await tx.delete(playerInjuries);
    if (matched.length)
      await tx.insert(playerInjuries).values(
        matched.map(({ playerId, report: r }) => ({
          playerId,
          status: r.status,
          injury: r.injury,
          returnDate: r.returnDate,
          note: r.note,
          detail: r.detail,
          reportedAt: r.reportedAt,
          source: "espn",
          sourcePlayerId: r.sourcePlayerId,
        })),
      );
  });
  const names = unmatched.map((r) => `${r.name} (${r.team ?? "?"})`);
  if (names.length) log(`injuries: no NHL player found for ${names.join(", ")}`);
  return { reports: reports.length, matched: matched.length, unmatched: names, added };
}

/**
 * Add new player news from ESPN (RotoWire notes), matched to NHL player ids, and drop items older than NEWS_DAYS.
 * Reads newest first and stops at the first page holding an item we already have, so a normal pass is one
 * request. `days` sets how far back an empty table fills (first run, or `pnpm ingest news 14`).
 */
export async function syncNews(db: AnyDb, api: NhlClient, { days = 7, now = new Date(), log = console.log } = {}) {
  const since = new Date(now.getTime() - days * 86_400_000);
  const have = new Map((await db.select({ id: playerNews.id, src: playerNews.sourcePlayerId, playerId: playerNews.playerId }).from(playerNews)).map((r) => [r.id, r]));
  const items = await fetchNews(api, { since, maxPages: Math.ceil(days * 4), known: (id) => have.has(id) });
  const fresh = items.filter((i) => !have.has(i.id));
  // ESPN athlete id → NHL id, from news and injury rows we've already matched.
  const bySource = new Map<string, number>();
  for (const r of have.values()) if (r.src) bySource.set(r.src, r.playerId);
  for (const r of await db.select({ src: playerInjuries.sourcePlayerId, playerId: playerInjuries.playerId }).from(playerInjuries)) if (r.src) bySource.set(r.src, r.playerId);

  const list = await db
    .select({ id: players.id, firstName: players.firstName, lastName: players.lastName, position: players.position, team: teams.abbrev })
    .from(players)
    .leftJoin(teams, eq(teams.id, players.currentTeamId));
  const rows: (typeof playerNews.$inferInsert)[] = [];
  const unmatched = new Set<string>();
  const looked = new Map<string, number | null>();
  for (const i of fresh) {
    let playerId = i.sourcePlayerId ? bySource.get(i.sourcePlayerId) : undefined;
    if (playerId == null) playerId = matchInjuries([i], list).matched[0]?.playerId;
    if (playerId == null) {
      // Not stored yet (call-ups, long-term IR): one NHL search per name per pass.
      const key = `${i.name}|${i.team}`;
      if (!looked.has(key)) looked.set(key, await findAndStorePlayer(db, api, i, new Set()).catch(() => null));
      playerId = looked.get(key) ?? undefined;
    }
    if (playerId == null) {
      unmatched.add(`${i.name} (${i.team ?? "?"})`);
      continue;
    }
    if (i.sourcePlayerId) bySource.set(i.sourcePlayerId, playerId);
    rows.push({ id: i.id, playerId, headline: i.headline, story: i.story, publishedAt: i.publishedAt, source: "rotowire", sourcePlayerId: i.sourcePlayerId });
  }
  if (rows.length) await db.insert(playerNews).values(rows).onConflictDoNothing();
  await db.delete(playerNews).where(lt(playerNews.publishedAt, new Date(now.getTime() - NEWS_DAYS * 86_400_000)));
  if (unmatched.size) log(`news: no NHL player found for ${[...unmatched].join(", ")}`);
  return { read: items.length, added: rows.length, unmatched: [...unmatched] };
}
