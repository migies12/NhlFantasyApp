import { getMatchup } from "@nhl/league";
import { api } from "@/lib/api";
import { requireDb } from "@/lib/leagues";

/** ?day=YYYY-MM-DD within the matchup's week (default: today or the nearest day of that week). */
export async function GET(req: Request, { params }: { params: Promise<{ id: string; matchupId: string }> }) {
  const { id, matchupId } = await params;
  const day = new URL(req.url).searchParams.get("day") ?? undefined;
  return api(req, (userId) => getMatchup(requireDb(), id, matchupId, userId, day));
}
