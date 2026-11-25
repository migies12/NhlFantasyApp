import { getProfile, updateProfile } from "@nhl/league";
import { api, body } from "@/lib/api";
import { requireDb } from "@/lib/leagues";

export async function GET(req: Request) {
  return api(req, (userId) => getProfile(requireDb(), userId));
}

/** { name, tagline, favoriteTeamId, accentColor } */
export async function PUT(req: Request) {
  const b = await body(req);
  return api(req, async (userId) => {
    await updateProfile(requireDb(), userId, b);
  });
}
