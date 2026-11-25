import { cancelClaim } from "@nhl/league";
import { api } from "@/lib/api";
import { requireDb } from "@/lib/leagues";

export async function DELETE(req: Request, { params }: { params: Promise<{ claimId: string }> }) {
  const { claimId } = await params;
  return api(req, async (userId) => {
    await cancelClaim(requireDb(), claimId, userId);
  });
}
