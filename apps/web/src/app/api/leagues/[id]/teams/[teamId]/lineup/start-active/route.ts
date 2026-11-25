import { startActivePlayers } from "@nhl/league";
import { api, body } from "@/lib/api";
import { requireDb } from "@/lib/leagues";

/** { day } — fill open active slots with bench players who play that day. */
export async function POST(req: Request, { params }: { params: Promise<{ teamId: string }> }) {
  const { teamId } = await params;
  const b = await body(req);
  return api(req, (userId) => startActivePlayers(requireDb(), teamId, userId, String(b.day ?? "")));
}
