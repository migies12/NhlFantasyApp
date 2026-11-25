import { autoSetWeek } from "@nhl/league";
import { api, body } from "@/lib/api";
import { requireDb } from "@/lib/leagues";

/** { day } — best lineup for every remaining day of that scoring week. */
export async function POST(req: Request, { params }: { params: Promise<{ teamId: string }> }) {
  const { teamId } = await params;
  const b = await body(req);
  return api(req, (userId) => autoSetWeek(requireDb(), teamId, userId, String(b.day ?? "")));
}
