import { getDraftState, rankedPlayerPool } from "@nhl/league";
import { api } from "@/lib/api";
import { requireDb } from "@/lib/leagues";

/** Undrafted players ranked by the league's scoring. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return api(req, async (userId) => {
    const db = requireDb();
    const state = await getDraftState(db, id, userId); // also checks membership
    const taken = new Set(state.picks.map((p) => p.playerId).filter((x): x is number => x !== null));
    const pool = await rankedPlayerPool(db, id);
    return { players: pool.filter((p) => !taken.has(p.playerId)) };
  });
}
