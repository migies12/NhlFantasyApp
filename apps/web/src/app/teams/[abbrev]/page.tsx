import { eq, teamGoalies, teams, teamUnitsWithNames } from "@nhl/db";
import { notFound } from "next/navigation";
import { DailyFaceoffLink } from "@/components/DailyFaceoffLink";
import { GoaliePanel } from "@/components/GoaliePanel";
import { SetupNotice } from "@/components/SetupNotice";
import { SkaterExplorer } from "@/components/SkaterExplorer";
import { UnitsPanel } from "@/components/UnitsPanel";
import { getDb, seasonLabel, seasonParam, todayEastern } from "@/lib/db";
import { skaterRows } from "@/lib/skaters";

export const dynamic = "force-dynamic";

export default async function TeamPage({ params, searchParams }: { params: Promise<{ abbrev: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const abbrev = (await params).abbrev.toUpperCase();
  const season = seasonParam((await searchParams).season);
  const db = getDb();
  if (!db) return <SetupNotice />;
  const [team] = await db.select().from(teams).where(eq(teams.abbrev, abbrev));
  if (!team) notFound();
  const [rows, units, goalies] = await Promise.all([
    skaterRows(db, season, abbrev),
    teamUnitsWithNames(db, team.id),
    teamGoalies(db, team.id, season, todayEastern()),
  ]);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-4">
        {team.logoUrl && <img src={team.logoUrl} alt="" className="h-14 w-14" />}
        <div className="mr-auto">
          <h1 className="text-2xl font-semibold tracking-tight">{team.name}</h1>
          <p className="text-sm text-[var(--text-secondary)]">{[team.conference, team.division].filter(Boolean).join(" · ")} · {seasonLabel(season)}</p>
        </div>
        <DailyFaceoffLink teamName={team.name} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <UnitsPanel rows={units} />
        <GoaliePanel data={goalies} />
      </div>
      <section>
        <h2 className="mb-2 font-semibold">Skaters</h2>
        <SkaterExplorer rows={rows} />
      </section>
    </div>
  );
}
