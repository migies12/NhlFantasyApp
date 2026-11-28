import { proposeTrade, tradesOverview } from "@nhl/league";
import { api, body } from "@/lib/api";
import { requireDb } from "@/lib/leagues";

/** Offers involving you, completed trades, and rosters with value numbers. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return api(req, (userId) => tradesOverview(requireDb(), id, userId));
}

/** { toTeamId, give: playerId[], get: playerId[], drops?: playerId[], message? } */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const b = await body(req);
  return api(req, (userId) => proposeTrade(requireDb(), id, userId, b));
}
