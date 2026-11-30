import { markPlayerNewsSeen, playerNewsList } from "@nhl/db";
import { LeagueError } from "@nhl/league";
import { api } from "@/lib/api";
import { requireDb } from "@/lib/leagues";

/** The signed-in user has read this player's news: clears his news dot for them until something newer comes in. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return api(req, async (userId) => {
    const pid = Number(id);
    if (!Number.isInteger(pid)) throw new LeagueError("invalid_input", "Unknown player.");
    const db = requireDb();
    // Only players with news get a row (also keeps unknown ids out of the table).
    if ((await playerNewsList(db, pid, { limit: 1 })).length === 0) return { seenAt: Date.now() };
    return markPlayerNewsSeen(db, userId, pid);
  });
}
