import {
  SANDBOX_MODE_COOKIE, SANDBOX_OFF_PATH, SANDBOX_ON_PATH, sandboxEnabled, sandboxUpstream,
} from "@nhl/sandbox/config";
import { NextResponse, type NextRequest } from "next/server";
import { LEAGUE_COOKIE, leagueIdFromPath } from "./lib/leagueContext";

/**
 * Sandbox toggle (temporary, for the testing phase). Visitors who turn it on get a cookie, and every request
 * they make (pages, actions, assets) is forwarded to the sandbox server, which has its own database, accounts
 * and sign-in cookies. Without RINK_LAB_SANDBOX_UPSTREAM this does nothing. To remove the feature, delete this
 * file and the "Try the sandbox" link.
 */
export function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const upstream = sandboxUpstream(process.env);

  if (pathname === SANDBOX_ON_PATH || pathname === SANDBOX_OFF_PATH) {
    if (!upstream && !sandboxEnabled(process.env)) return NextResponse.next(); // feature off: plain 404
    const on = pathname === SANDBOX_ON_PATH && !!upstream;
    const res = NextResponse.redirect(new URL(on ? "/sandbox" : "/leagues", req.url));
    if (on) {
      res.cookies.set(SANDBOX_MODE_COOKIE, "sandbox", {
        path: "/", httpOnly: true, sameSite: "lax", secure: req.nextUrl.protocol === "https:", maxAge: 7 * 86_400,
      });
    } else res.cookies.delete(SANDBOX_MODE_COOKIE);
    return res;
  }

  if (upstream && req.cookies.get(SANDBOX_MODE_COOKIE)?.value === "sandbox") {
    return NextResponse.rewrite(new URL(pathname + search, upstream));
  }

  // Remember the league the person is in, so other pages can keep showing it (see lib/leagueContext.ts).
  const leagueId = leagueIdFromPath(pathname);
  const res = NextResponse.next();
  if (leagueId && req.cookies.get(LEAGUE_COOKIE)?.value !== leagueId) {
    res.cookies.set(LEAGUE_COOKIE, leagueId, { path: "/", httpOnly: true, sameSite: "lax", secure: req.nextUrl.protocol === "https:", maxAge: 180 * 86_400 });
  }
  return res;
}
