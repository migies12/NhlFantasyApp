import { getLineup, saveLineup, type Assignment } from "@nhl/league";
import { api, body } from "@/lib/api";
import { requireDb } from "@/lib/leagues";

type Ctx = { params: Promise<{ teamId: string }> };

/** ?day=YYYY-MM-DD (default: today, Eastern). */
export async function GET(req: Request, { params }: Ctx) {
  const { teamId } = await params;
  const day = new URL(req.url).searchParams.get("day") ?? undefined;
  return api(req, (userId) => getLineup(requireDb(), teamId, userId, day));
}

/** { day, assignments: [{ playerId, slot }] } — the whole lineup for that day. */
export async function PUT(req: Request, { params }: Ctx) {
  const { teamId } = await params;
  const b = await body(req);
  return api(req, async (userId) => {
    await saveLineup(requireDb(), teamId, userId, String(b.day ?? ""), (b.assignments ?? []) as Assignment[]);
  });
}
