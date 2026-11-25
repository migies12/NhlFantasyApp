import { LeagueError, pauseDraft, resumeDraft, startDraft, undoLastPick } from "@nhl/league";
import { api, body } from "@/lib/api";
import { requireDb } from "@/lib/leagues";

const ACTIONS = { start: startDraft, pause: pauseDraft, resume: resumeDraft, undo: undoLastPick } as const;

/** Commissioner controls: { action: "start" | "pause" | "resume" | "undo" } */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { action } = await body(req);
  return api(req, async (userId) => {
    const fn = ACTIONS[action as keyof typeof ACTIONS];
    if (!fn) throw new LeagueError("invalid_input", "Unknown action.");
    await fn(requireDb(), id, userId);
  });
}
