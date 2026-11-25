import { waiverOverview } from "@nhl/league";
import { api } from "@/lib/api";
import { requireDb } from "@/lib/leagues";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return api(req, (userId) => waiverOverview(requireDb(), id, userId));
}
