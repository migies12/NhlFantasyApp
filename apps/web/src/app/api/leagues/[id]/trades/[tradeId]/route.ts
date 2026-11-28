import { cancelTrade, LeagueError, respondToTrade, reviewTrade } from "@nhl/league";
import { api, body } from "@/lib/api";
import { requireDb } from "@/lib/leagues";

/** { action: "accept" | "reject" | "cancel" | "approve" | "veto", note? } */
export async function POST(req: Request, { params }: { params: Promise<{ tradeId: string }> }) {
  const { tradeId } = await params;
  const b = await body(req);
  return api(req, async (userId) => {
    const db = requireDb();
    switch (b.action) {
      case "accept":
      case "reject":
        return respondToTrade(db, tradeId, userId, b.action);
      case "cancel":
        return cancelTrade(db, tradeId, userId);
      case "approve":
      case "veto":
        return reviewTrade(db, tradeId, userId, b.action, typeof b.note === "string" ? b.note : null);
      default:
        throw new LeagueError("invalid_input", "Unknown action.");
    }
  });
}
