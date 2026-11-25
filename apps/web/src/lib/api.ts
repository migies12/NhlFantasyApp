import "server-only";
import { isLeagueError, type LeagueErrorCode } from "@nhl/league";
import { NextResponse } from "next/server";
import { auth } from "./auth";

const STATUS: Record<LeagueErrorCode, number> = {
  not_found: 404, forbidden: 403, invalid_input: 400, league_full: 409,
  invite_invalid: 404, invite_expired: 410, invite_revoked: 410, invite_used_up: 410,
};

/**
 * JSON endpoint wrapper shared by the web app and a future phone app: resolves the signed-in user
 * (cookie or bearer session) and maps rule violations to HTTP status codes.
 */
export async function api<T>(req: Request, fn: (userId: string) => Promise<T>) {
  const session = await auth.api.getSession({ headers: req.headers });
  if (!session) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  try {
    const data = await fn(session.user.id);
    return NextResponse.json(data ?? { ok: true }, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    if (isLeagueError(e)) return NextResponse.json({ error: e.message, code: e.code }, { status: STATUS[e.code] });
    console.error(e);
    return NextResponse.json({ error: "Something went wrong." }, { status: 500 });
  }
}

export async function body(req: Request): Promise<Record<string, unknown>> {
  try {
    return (await req.json()) as Record<string, unknown>;
  } catch {
    return {};
  }
}

/** Reads an uploaded image sent as the raw request body (Content-Type = the image type). */
export async function imageBody(req: Request) {
  const contentType = (req.headers.get("content-type") ?? "").split(";")[0]!.trim();
  const bytes = new Uint8Array(await req.arrayBuffer());
  return { contentType, bytes };
}
