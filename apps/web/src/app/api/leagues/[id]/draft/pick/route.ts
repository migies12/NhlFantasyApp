import { makePick } from "@nhl/league";
import { api, body } from "@/lib/api";
import { requireDb } from "@/lib/leagues";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { playerId } = await body(req);
  return api(req, async (userId) => {
    await makePick(requireDb(), id, userId, Number(playerId));
  });
}
