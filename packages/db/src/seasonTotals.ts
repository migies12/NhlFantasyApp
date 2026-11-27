import { and, asc, desc, eq, sql } from "drizzle-orm";
import { alias, type PgDatabase, type PgQueryResultHKT } from "drizzle-orm/pg-core";
import { games, players, playerSeasonTotals as pst, teams } from "./schema";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyDb = PgDatabase<PgQueryResultHKT, any>;

/** Seasons loaded into player_season_totals, newest first. */
export async function seasonsWithTotals(db: AnyDb, gameType = 2): Promise<number[]> {
  const rows = await db.selectDistinct({ season: pst.season }).from(pst).where(eq(pst.gameType, gameType)).orderBy(desc(pst.season));
  return rows.map((r) => r.season);
}

/** Every player's line for one season from the NHL's season totals, with today's headshot when we know the player. */
export async function seasonTotalsTable(db: AnyDb, season: number, gameType = 2) {
  return db
    .select({
      playerId: pst.playerId,
      name: pst.name,
      position: pst.position,
      teams: pst.teams,
      headshotUrl: players.headshotUrl,
      known: sql<boolean>`${players.id} is not null`,
      gp: pst.gp,
      goals: pst.goals,
      assists: pst.assists,
      points: pst.points,
      plusMinus: pst.plusMinus,
      pim: pst.pim,
      ppg: pst.ppg,
      ppa: pst.ppa,
      shg: pst.shg,
      sha: pst.sha,
      gwg: pst.gwg,
      sog: pst.sog,
      hits: pst.hits,
      blocks: pst.blocks,
      takeaways: pst.takeaways,
      giveaways: pst.giveaways,
      fow: pst.fow,
      fol: pst.fol,
      toiSeconds: pst.toiSeconds,
      gamesStarted: pst.gamesStarted,
      wins: pst.wins,
      losses: pst.losses,
      otl: pst.otl,
      shotsAgainst: pst.shotsAgainst,
      saves: pst.saves,
      goalsAgainst: pst.goalsAgainst,
      shutouts: pst.shutouts,
    })
    .from(pst)
    .leftJoin(players, eq(players.id, pst.playerId))
    .where(and(eq(pst.season, season), eq(pst.gameType, gameType)))
    .orderBy(desc(pst.points));
}

/** One player's NHL career, one row per season and game type, oldest first. */
export async function playerCareer(db: AnyDb, playerId: number) {
  return db.select().from(pst).where(eq(pst.playerId, playerId)).orderBy(asc(pst.season), asc(pst.gameType));
}

/**
 * Teams with a game on a date (Eastern, as the NHL dates games), keyed by team abbreviation:
 * the opponent, home or away, and the start time.
 */
export async function gamesOnDate(db: AnyDb, date: string) {
  const home = alias(teams, "home");
  const away = alias(teams, "away");
  const rows = await db
    .select({ id: games.id, start: games.startTimeUtc, state: games.state, home: home.abbrev, away: away.abbrev })
    .from(games)
    .innerJoin(home, eq(home.id, games.homeTeamId))
    .innerJoin(away, eq(away.id, games.awayTeamId))
    .where(eq(games.gameDate, date));
  const out: Record<string, { opponent: string; home: boolean; start: string | null; state: string }> = {};
  for (const g of rows) {
    const start = g.start ? new Date(g.start).toISOString() : null;
    out[g.home] = { opponent: g.away, home: true, start, state: g.state };
    out[g.away] = { opponent: g.home, home: false, start, state: g.state };
  }
  return out;
}
