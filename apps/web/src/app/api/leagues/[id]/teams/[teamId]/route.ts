import { updateTeamBranding } from "@nhl/league";
import { api, body } from "@/lib/api";
import { requireDb } from "@/lib/leagues";

/** { name, abbrev, motto } */
export async function PUT(req: Request, { params }: { params: Promise<{ teamId: string }> }) {
  const { teamId } = await params;
  const b = await body(req);
  return api(req, async (userId) => {
    await updateTeamBranding(requireDb(), teamId, userId, b);
  });
}
