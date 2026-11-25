import { eq, skaterSeasonTable, teams } from "@nhl/db";

import { notFound } from "next/navigation";
import { SetupNotice } from "@/components/SetupNotice";
import { SkaterExplorer } from "@/components/SkaterExplorer";
import { getDb, seasonLabel, seasonParam } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function TeamPage({ params, searchParams }: { params: Promise<{ abbrev: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const abbrev = (await params).abbrev.toUpperCase();
  const season = seasonParam((await searchParams).season);
  const db = getDb();
  if (!db) return <SetupNotice />;
  const [team] = await db.select().from(teams).where(eq(teams.abbrev, abbrev));
  if (!team) notFound();
  const rows = (await skaterSeasonTable(db, season)).filter((r) => r.team === abbrev);
  return (
    <div>
      <div className="mb-4 flex items-center gap-3">
        {team.logoUrl && <img src={team.logoUrl} alt="" className="h-12 w-12" />}
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{team.name}</h1>
          <p className="text-sm text-[var(--text-secondary)]">{[team.conference, team.division].filter(Boolean).join(" · ")} · {seasonLabel(season)}</p>
        </div>
      </div>
      <SkaterExplorer rows={rows} />
    </div>
  );
}
