import { and, eq, sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { games, playerGameStats, players, teams } from "./schema";
import { sinceDate } from "./queries";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyDb = PgDatabase<PgQueryResultHKT, any>;

const n = (col: unknown) => sql<number>`coalesce(sum(${col}), 0)::int`;

/** Season totals for every goalie who played (any minutes), in the stat names fantasy scoring uses. */
export async function goalieSeasonTable(db: AnyDb, season: number, gameType = 2, since?: string) {
  return db
    .select({
      playerId: players.id,
      name: sql<string>`${players.firstName} || ' ' || ${players.lastName}`,
      position: players.position,
      team: teams.abbrev,
      teamLogo: teams.logoUrl,
      headshotUrl: players.headshotUrl,
      gp: sql<number>`count(*)::int`,
      gs: sql<number>`count(*) filter (where ${playerGameStats.started})::int`,
      wins: sql<number>`count(*) filter (where ${playerGameStats.decision} = 'W')::int`,
      losses: sql<number>`count(*) filter (where ${playerGameStats.decision} = 'L')::int`,
      otl: sql<number>`count(*) filter (where ${playerGameStats.decision} = 'O')::int`,
      shotsAgainst: n(playerGameStats.shotsAgainst),
      saves: n(playerGameStats.saves),
      goalsAgainst: n(playerGameStats.goalsAgainst),
      shutouts: sql<number>`count(*) filter (where ${playerGameStats.decision} = 'W' and coalesce(${playerGameStats.goalsAgainst}, 0) = 0)::int`,
      toiSeconds: n(playerGameStats.toiSeconds),
    })
    .from(playerGameStats)
    .innerJoin(games, eq(games.id, playerGameStats.gameId))
    .innerJoin(players, eq(players.id, playerGameStats.playerId))
    .leftJoin(teams, eq(teams.id, players.currentTeamId))
    .where(and(eq(games.season, season), eq(games.gameType, gameType), eq(playerGameStats.position, "G"), sql`${playerGameStats.toiSeconds} > 0`, sinceDate(since)))
    .groupBy(players.id, teams.abbrev, teams.logoUrl);
}
