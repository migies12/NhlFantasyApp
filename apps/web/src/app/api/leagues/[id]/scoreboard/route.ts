import { getScoreboard } from "@nhl/league";
import { api } from "@/lib/api";
import { requireDb } from "@/lib/leagues";

/** ?week=N (default: the current week). */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const w = Number(new URL(req.url).searchParams.get("week"));
  return api(req, (userId) => getScoreboard(requireDb(), id, userId, Number.isInteger(w) && w > 0 ? w : undefined));
}
