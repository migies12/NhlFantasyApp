import { getDraftState, saveDraftSetup } from "@nhl/league";
import { api, body } from "@/lib/api";
import { requireDb } from "@/lib/leagues";

type Ctx = { params: Promise<{ id: string }> };

/** Live draft snapshot. Clients poll this every few seconds. */
export async function GET(req: Request, { params }: Ctx) {
  const { id } = await params;
  return api(req, (userId) => getDraftState(requireDb(), id, userId));
}

/** Commissioner: save rounds, pick clock and order before the draft starts. */
export async function PUT(req: Request, { params }: Ctx) {
  const { id } = await params;
  const b = await body(req);
  return api(req, (userId) =>
    saveDraftSetup(requireDb(), id, userId, {
      rounds: b.rounds as number,
      pickSeconds: (b.pickSeconds ?? null) as number | null,
      order: b.order === "random" ? "random" : (b.order as string[]),
    }),
  );
}
