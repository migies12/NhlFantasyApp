import { eq } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { playerInjuries } from "./schema";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyDb = PgDatabase<PgQueryResultHKT, any>;

/** What every player row needs for its injury tag (small: sent to the browser on every page). */
export interface InjuryBrief {
  status: string;
  injury: string | null;
  returnDate: string | null;
}

/** Everyone on the current injury report, keyed by NHL player id. About 150 rows. */
export async function currentInjuries(db: AnyDb): Promise<Record<number, InjuryBrief>> {
  const rows = await db
    .select({ playerId: playerInjuries.playerId, status: playerInjuries.status, injury: playerInjuries.injury, returnDate: playerInjuries.returnDate })
    .from(playerInjuries);
  return Object.fromEntries(rows.map(({ playerId, ...r }) => [playerId, r]));
}

/** One player's full report (player page), or null when he's healthy. */
export async function playerInjury(db: AnyDb, playerId: number) {
  const [r] = await db.select().from(playerInjuries).where(eq(playerInjuries.playerId, playerId));
  return r ?? null;
}
