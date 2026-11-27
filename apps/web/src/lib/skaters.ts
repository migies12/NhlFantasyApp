import "server-only";
import { allPlayerUnits, skaterSeasonTable, specialTeamsToi, teams, type Db } from "@nhl/db";
import type { SkaterRow } from "@/components/SkaterExplorer";

/** Season (or since a date) skater rows plus current special-teams units, PP/PK TOI and team logos. */
export async function skaterRows(db: Db, season: number, teamAbbrev?: string, since?: string): Promise<SkaterRow[]> {
  const [base, units, st, logos] = await Promise.all([
    skaterSeasonTable(db, season, 2, since),
    allPlayerUnits(db),
    specialTeamsToi(db, season, 2, since),
    db.select({ abbrev: teams.abbrev, logo: teams.logoUrl }).from(teams),
  ]);
  const logo = new Map(logos.map((t) => [t.abbrev, t.logo]));
  return base
    .filter((r) => !teamAbbrev || r.team === teamAbbrev)
    .map((r) => ({
      ...r,
      units: (units.get(r.playerId) ?? []).map((u) => u.label),
      ppToi: st.get(r.playerId)?.pp ?? 0,
      shToi: st.get(r.playerId)?.sh ?? 0,
      teamLogo: r.team ? (logo.get(r.team) ?? null) : null,
    }));
}
