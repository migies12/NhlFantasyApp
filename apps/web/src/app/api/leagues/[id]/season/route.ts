import { generateSchedule, getSeason } from "@nhl/league";
import { api, body } from "@/lib/api";
import { requireDb } from "@/lib/leagues";

/** Scoring weeks and matchups. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return api(req, (userId) => getSeason(requireDb(), id, userId));
}

/** Commissioner: build or rebuild the schedule before week 1. { start?: "YYYY-MM-DD" } */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const b = await body(req);
  return api(req, (userId) => generateSchedule(requireDb(), id, userId, { start: typeof b.start === "string" ? b.start : null }));
}
