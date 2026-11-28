/**
 * Multi-position eligibility read from how players were used (faceoffs taken per game), regular season,
 * the two most recent seasons with games. Computed in one query and cached for a while per process, so
 * every page can look players up without a join. Rule: `eligibilityFrom` in positions.ts.
 */
import { games, playerGameStats, players } from "@nhl/db";
import { and, eq, gte, inArray, sql } from "drizzle-orm";
import { eligibilityFrom } from "./positions";
import type { AnyDb } from "./service";

const TTL_MS = 30 * 60_000;
const cache = new WeakMap<object, { at: number; map: Promise<Map<number, string>> }>();

async function load(db: AnyDb): Promise<Map<number, string>> {
  const [latest] = await db.select({ season: sql<number | null>`max(${games.season})` }).from(games).where(and(eq(games.gameType, 2), sql`${games.processedAt} is not null`));
  const out = new Map<number, string>();
  if (!latest?.season) return out;
  const fo = sql`(${playerGameStats.fow} + ${playerGameStats.fol})`;
  const rows = await db
    .select({
      playerId: players.id,
      listed: players.position,
      shoots: players.shootsCatches,
      games: sql<number>`count(*)::int`,
      centerGames: sql<number>`count(*) filter (where ${fo} >= 5)::int`,
      wingGames: sql<number>`count(*) filter (where ${fo} <= 1)::int`,
    })
    .from(playerGameStats)
    .innerJoin(games, eq(games.id, playerGameStats.gameId))
    .innerJoin(players, eq(players.id, playerGameStats.playerId))
    .where(and(eq(games.gameType, 2), gte(games.season, latest.season - 10001), inArray(players.position, ["C", "L", "R"]), sql`${playerGameStats.toiSeconds} > 0`))
    .groupBy(players.id);
  for (const r of rows) {
    const e = eligibilityFrom(r);
    if (e.includes("/")) out.set(r.playerId, e);
  }
  return out;
}

/** playerId → position string for players with more than one position ("L/C"). Everyone else: listed position. */
export function positionMap(db: AnyDb, now = Date.now()): Promise<Map<number, string>> {
  const hit = cache.get(db);
  if (hit && now - hit.at < TTL_MS) return hit.map;
  const map = load(db).catch((e) => {
    cache.delete(db);
    throw e;
  });
  cache.set(db, { at: now, map });
  return map;
}

/** Replaces each row's listed `position` with its fantasy eligibility. */
export async function withEligibility<T extends { playerId: number | null; position: string | null }>(db: AnyDb, rows: T[]): Promise<T[]> {
  const map = await positionMap(db);
  return rows.map((r) => (r.playerId !== null && map.has(r.playerId) ? { ...r, position: map.get(r.playerId)! } : r));
}

/** One player's fantasy eligibility. */
export async function eligibilityOf(db: AnyDb, playerId: number, listed: string): Promise<string> {
  return (await positionMap(db)).get(playerId) ?? listed;
}
