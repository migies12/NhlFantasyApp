import { addFreeAgent } from "@nhl/league";
import { api, body } from "@/lib/api";
import { requireDb } from "@/lib/leagues";

/** { playerId, dropPlayerId? } */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const b = await body(req);
  return api(req, async (userId) => {
    await addFreeAgent(requireDb(), id, userId, Number(b.playerId), b.dropPlayerId ? Number(b.dropPlayerId) : null);
  });
}
