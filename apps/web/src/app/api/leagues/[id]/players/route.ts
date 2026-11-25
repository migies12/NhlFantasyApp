import { leaguePlayers } from "@nhl/league";
import { api } from "@/lib/api";
import { requireDb } from "@/lib/leagues";

/** All players ranked by league scoring, with availability (free agent, waivers, or which team). */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return api(req, (userId) => leaguePlayers(requireDb(), id, userId));
}
