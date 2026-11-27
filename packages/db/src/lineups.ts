import { and, asc, desc, eq, gte, inArray, or, sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { sinceDate } from "./queries";
import { gameStarters, games, playerGameOnIce, playerGameStats, players, teamUnits, teams } from "./schema";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyDb = PgDatabase<PgQueryResultHKT, any>;

export type UnitLabel = "PP1" | "PP2" | "PK1" | "PK2";
export interface PlayerUnit {
  playerId: number;
  label: UnitLabel;
  secondsPerGame: number;
  games: number;
}

const label = (kind: string, unit: number) => `${kind}${unit}` as UnitLabel;

/** Every player's current special-teams units (from the last few games), keyed by player id. */
export async function allPlayerUnits(db: AnyDb): Promise<Map<number, PlayerUnit[]>> {
  const rows = await db.select().from(teamUnits);
  const out = new Map<number, PlayerUnit[]>();
  for (const r of rows) {
    const list = out.get(r.playerId) ?? [];
    list.push({ playerId: r.playerId, label: label(r.kind, r.unit), secondsPerGame: r.secondsPerGame, games: r.games });
    out.set(r.playerId, list.sort((a, b) => a.label.localeCompare(b.label)));
  }
  return out;
}

/** One team's PP1/PP2/PK1/PK2 with player names, most-used first within each unit. */
export async function teamUnitsWithNames(db: AnyDb, teamId: number) {
  const rows = await db
    .select({
      playerId: teamUnits.playerId,
      kind: teamUnits.kind,
      unit: teamUnits.unit,
      secondsPerGame: teamUnits.secondsPerGame,
      games: teamUnits.games,
      firstName: players.firstName,
      lastName: players.lastName,
      position: players.position,
      computedAt: teamUnits.computedAt,
    })
    .from(teamUnits)
    .innerJoin(players, eq(players.id, teamUnits.playerId))
    .where(eq(teamUnits.teamId, teamId))
    .orderBy(desc(teamUnits.secondsPerGame));
  return rows.map((r) => ({ ...r, label: label(r.kind, r.unit) }));
}

/** Season power-play and short-handed TOI per player (regular season). */
export async function specialTeamsToi(db: AnyDb, season: number, gameType = 2, since?: string) {
  const rows = await db
    .select({
      playerId: playerGameOnIce.playerId,
      pp: sql<number>`coalesce(sum(${playerGameOnIce.toiSeconds}) filter (where ${playerGameOnIce.strength} = 'PP'), 0)::int`,
      sh: sql<number>`coalesce(sum(${playerGameOnIce.toiSeconds}) filter (where ${playerGameOnIce.strength} = 'SH'), 0)::int`,
    })
    .from(playerGameOnIce)
    .innerJoin(games, eq(games.id, playerGameOnIce.gameId))
    .where(and(eq(games.season, season), eq(games.gameType, gameType), sinceDate(since)))
    .groupBy(playerGameOnIce.playerId);
  return new Map(rows.map((r) => [r.playerId, r]));
}

export type StarterStatus = "confirmed" | "projected" | "unknown";

export interface GoalieOutlook {
  playerId: number;
  name: string;
  starts: number;
  gamesPlayed: number;
  startsLast5: number;
  startedLastGame: boolean;
  lastStart: string | null;
  /** for the team's next game */
  status: "confirmed-starter" | "confirmed-backup" | "projected-starter" | "backup";
}

export interface TeamGoalies {
  nextGame: { id: number; date: string; opponent: string; home: boolean; state: string } | null;
  confirmed: boolean;
  goalies: GoalieOutlook[];
}

/**
 * A team's goalies with season starts and who is in net next game: confirmed once the NHL lists
 * the starter (game under way), otherwise projected from recent starts.
 */
export async function teamGoalies(db: AnyDb, teamId: number, season: number, today: string): Promise<TeamGoalies> {
  const played = await db
    .select({ gameId: games.id, date: games.gameDate, playerId: playerGameStats.playerId, started: playerGameStats.started, toi: playerGameStats.toiSeconds })
    .from(playerGameStats)
    .innerJoin(games, eq(games.id, playerGameStats.gameId))
    .where(and(eq(playerGameStats.teamId, teamId), eq(playerGameStats.position, "G"), eq(games.season, season), eq(games.gameType, 2)))
    .orderBy(desc(games.gameDate));

  const teamGameIds = [...new Set(played.map((p) => p.gameId))]; // newest first
  const last5 = new Set(teamGameIds.slice(0, 5));
  const lastGame = teamGameIds[0];

  const [next] = await db
    .select({ id: games.id, date: games.gameDate, state: games.state, homeTeamId: games.homeTeamId, awayTeamId: games.awayTeamId })
    .from(games)
    .where(and(or(eq(games.homeTeamId, teamId), eq(games.awayTeamId, teamId)), gte(games.gameDate, today), sql`${games.processedAt} is null`))
    .orderBy(asc(games.gameDate))
    .limit(1);
  let nextGame: TeamGoalies["nextGame"] = null;
  let confirmedId: number | null = null;
  if (next) {
    const home = next.homeTeamId === teamId;
    const [opp] = await db.select({ abbrev: teams.abbrev }).from(teams).where(eq(teams.id, home ? next.awayTeamId : next.homeTeamId));
    nextGame = { id: next.id, date: String(next.date), opponent: opp?.abbrev ?? "?", home, state: next.state };
    const [c] = await db.select().from(gameStarters).where(and(eq(gameStarters.gameId, next.id), eq(gameStarters.teamId, teamId)));
    confirmedId = c?.playerId ?? null;
  }

  // Goalies who dressed (started or backed up) in any of the team's last 10 games. The roster table
  // can hold camp goalies from preseason, so don't trust currentTeamId alone.
  const last10 = new Set(teamGameIds.slice(0, 10));
  const ids = [...new Set(played.filter((p) => last10.has(p.gameId)).map((p) => p.playerId))];
  if (confirmedId && !ids.includes(confirmedId)) ids.push(confirmedId);
  const names = ids.length
    ? await db.select({ id: players.id, first: players.firstName, last: players.lastName }).from(players).where(inArray(players.id, ids))
    : [];

  const goalies = ids.map((id) => {
    const mine = played.filter((p) => p.playerId === id);
    const starts = mine.filter((p) => p.started);
    const n = names.find((x) => x.id === id);
    return {
      playerId: id,
      name: n ? `${n.first} ${n.last}`.trim() : String(id),
      starts: starts.length,
      gamesPlayed: mine.filter((p) => p.toi > 0).length,
      startsLast5: starts.filter((p) => last5.has(p.gameId)).length,
      startedLastGame: starts.some((p) => p.gameId === lastGame),
      lastStart: starts[0] ? String(starts[0].date) : null,
      status: "backup" as GoalieOutlook["status"],
    };
  });

  if (confirmedId) {
    for (const g of goalies) g.status = g.playerId === confirmedId ? "confirmed-starter" : "confirmed-backup";
  } else if (goalies.length) {
    const projected = [...goalies].sort(
      (a, b) => b.startsLast5 - a.startsLast5 || Number(b.startedLastGame) - Number(a.startedLastGame) || b.starts - a.starts,
    )[0]!;
    projected.status = "projected-starter";
  }
  goalies.sort((a, b) => b.starts - a.starts);
  return { nextGame, confirmed: confirmedId != null, goalies };
}

/** Next-game outlook for one goalie (on their current team). */
export async function goalieOutlook(db: AnyDb, playerId: number, season: number, today: string) {
  const [p] = await db.select({ teamId: players.currentTeamId }).from(players).where(eq(players.id, playerId));
  if (!p?.teamId) return null;
  const t = await teamGoalies(db, p.teamId, season, today);
  const me = t.goalies.find((g) => g.playerId === playerId);
  return me ? { ...t, me } : null;
}

