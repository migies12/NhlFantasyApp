import { dropPlayer } from "@nhl/league";
import { api, body } from "@/lib/api";
import { requireDb } from "@/lib/leagues";

/** { playerId } */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const b = await body(req);
  return api(req, async (userId) => {
    await dropPlayer(requireDb(), id, userId, Number(b.playerId));
  });
}
