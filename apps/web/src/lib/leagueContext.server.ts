import "server-only";
import { getLeagueView } from "@nhl/league";
import { cookies } from "next/headers";
import type { LeagueContext } from "@/components/league/LeagueContextBar";
import { getDb } from "./db";
import { LEAGUE_COOKIE } from "./leagueContext";
import type { CurrentUser } from "./session";

/** The league this person is in (from the cookie), if they're still a member. */
export async function currentLeagueContext(user: CurrentUser | null): Promise<LeagueContext | null> {
  const id = (await cookies()).get(LEAGUE_COOKIE)?.value;
  const db = getDb();
  if (!id || !user || !db) return null;
  try {
    const view = await getLeagueView(db, id, user.id);
    const mine = view.teams.find((t) => t.mine);
    return { id, name: view.league.name, myTeam: mine ? { id: mine.id, name: mine.name, abbrev: mine.abbrev, logoUrl: mine.logoUrl } : null };
  } catch {
    return null; // left the league, or a league from the sandbox: no bar
  }
}
