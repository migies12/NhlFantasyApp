import { and, desc, eq, gte, max } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { playerNews, playerNewsSeen } from "./schema";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyDb = PgDatabase<PgQueryResultHKT, any>;

/** How far back the news icon looks: players with nothing newer than this show no icon. */
export const NEWS_DAYS = 30;
const daysAgo = (now: Date, days: number) => new Date(now.getTime() - days * 86_400_000);

/**
 * Every player with recent news, keyed by NHL player id, with the time of his newest item (epoch ms).
 * A few hundred numbers: sent to the browser on every page so each player row can show its news icon.
 */
export async function latestNewsByPlayer(db: AnyDb, now = new Date()): Promise<Record<number, number>> {
  const rows = await db
    .select({ playerId: playerNews.playerId, latest: max(playerNews.publishedAt) })
    .from(playerNews)
    .where(gte(playerNews.publishedAt, daysAgo(now, NEWS_DAYS)))
    .groupBy(playerNews.playerId);
  return Object.fromEntries(rows.filter((r) => r.latest).map((r) => [r.playerId, new Date(r.latest!).getTime()]));
}

/** When this user last opened each player's news (epoch ms), for players opened in the last NEWS_DAYS. */
export async function newsSeenByUser(db: AnyDb, userId: string, now = new Date()): Promise<Record<number, number>> {
  const rows = await db
    .select({ playerId: playerNewsSeen.playerId, seenAt: playerNewsSeen.seenAt })
    .from(playerNewsSeen)
    .where(and(eq(playerNewsSeen.userId, userId), gte(playerNewsSeen.seenAt, daysAgo(now, NEWS_DAYS))));
  return Object.fromEntries(rows.map((r) => [r.playerId, r.seenAt.getTime()]));
}

/** One player's recent news, newest first. */
export async function playerNewsList(db: AnyDb, playerId: number, { limit = 10, now = new Date() } = {}) {
  return db
    .select({ id: playerNews.id, headline: playerNews.headline, story: playerNews.story, publishedAt: playerNews.publishedAt, source: playerNews.source })
    .from(playerNews)
    .where(and(eq(playerNews.playerId, playerId), gte(playerNews.publishedAt, daysAgo(now, NEWS_DAYS))))
    .orderBy(desc(playerNews.publishedAt))
    .limit(limit);
}

/** Record that the user has read this player's news up to now. */
export async function markPlayerNewsSeen(db: AnyDb, userId: string, playerId: number, now = new Date()) {
  await db
    .insert(playerNewsSeen)
    .values({ userId, playerId, seenAt: now })
    .onConflictDoUpdate({ target: [playerNewsSeen.userId, playerNewsSeen.playerId], set: { seenAt: now } });
  return { seenAt: now.getTime() };
}
