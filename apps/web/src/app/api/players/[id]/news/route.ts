import { playerNewsList } from "@nhl/db";
import { LeagueError } from "@nhl/league";
import { api } from "@/lib/api";
import { requireDb } from "@/lib/leagues";

/** The player's news from the last 30 days, newest first (RotoWire notes via ESPN). */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return api(req, async () => {
    const pid = Number(id);
    if (!Number.isInteger(pid)) throw new LeagueError("invalid_input", "Unknown player.");
    const items = await playerNewsList(requireDb(), pid);
    return { items: items.map((i) => ({ ...i, publishedAt: i.publishedAt.getTime() })) };
  });
}
