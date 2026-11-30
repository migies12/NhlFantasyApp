import { LeagueError, playerDayPoints } from "@nhl/league";
import { api } from "@/lib/api";
import { requireDb } from "@/lib/leagues";

/** ?day=YYYY-MM-DD: how the player's fantasy points that day add up under the league's scoring. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string; playerId: string }> }) {
  const { id, playerId } = await params;
  const day = new URL(req.url).searchParams.get("day") ?? "";
  return api(req, (userId) => {
    const pid = Number(playerId);
    if (!Number.isInteger(pid)) throw new LeagueError("invalid_input", "Unknown player.");
    return playerDayPoints(requireDb(), id, userId, pid, day);
  });
}
