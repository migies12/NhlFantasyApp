import { removeTeamLogo, setTeamLogo } from "@nhl/league";
import { api, imageBody } from "@/lib/api";
import { requireDb } from "@/lib/leagues";

export async function POST(req: Request, { params }: { params: Promise<{ teamId: string }> }) {
  const { teamId } = await params;
  const { contentType, bytes } = await imageBody(req);
  return api(req, async (userId) => ({ logoUrl: await setTeamLogo(requireDb(), teamId, userId, contentType, bytes) }));
}

export async function DELETE(req: Request, { params }: { params: Promise<{ teamId: string }> }) {
  const { teamId } = await params;
  return api(req, async (userId) => {
    await removeTeamLogo(requireDb(), teamId, userId);
  });
}
