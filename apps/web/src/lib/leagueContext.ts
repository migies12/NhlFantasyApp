/**
 * "You're in this league" context: opening any league page remembers the league in a cookie, and every
 * other page then shows a slim league bar (My team, scoreboard, players…) until the person presses Leave.
 * Plain module (no server-only imports) so proxy.ts can use it.
 */
export const LEAGUE_COOKIE = "rinklab-league";

/** The league id in a path like /leagues/abc/teams/x, or null. */
export function leagueIdFromPath(pathname: string): string | null {
  const m = /^\/leagues\/([^/]+)/.exec(pathname);
  return m && m[1] !== "leave" ? decodeURIComponent(m[1]!) : null;
}
