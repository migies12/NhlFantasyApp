import { eq, teamGoalies, teams, teamUnitsWithNames } from "@nhl/db";
import { notFound } from "next/navigation";
import { TeamLogo } from "@/components/Badges";
import { DailyFaceoffLink } from "@/components/DailyFaceoffLink";
import { GoaliePanel } from "@/components/GoaliePanel";
import { SetupNotice } from "@/components/SetupNotice";
import { SkaterExplorer } from "@/components/SkaterExplorer";
import { UnitsPanel } from "@/components/UnitsPanel";
import { getDb, seasonLabel, seasonParam, todayEastern } from "@/lib/db";
import { skaterRows } from "@/lib/skaters";
import { teamColor } from "@/lib/teamColors";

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
      <div className="flex flex-wrap items-center gap-5 border-b-4 pb-5" style={{ borderBottomColor: teamColor(team.abbrev) }}>
        <TeamLogo src={team.logoUrl} size={80} className="h-20 w-20" />
        <div className="mr-auto">
          <p className="text-[var(--ink-2)]">{team.division ? `${team.division} Division` : team.conference} {seasonLabel(season)}</p>
          <h1 className="page-title">{team.name}</h1>
        </div>
        <DailyFaceoffLink teamName={team.name} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <UnitsPanel rows={units} />
        <GoaliePanel data={goalies} />
      </div>
      <section>
        <h2 className="section-title mb-3">Skaters</h2>
        <SkaterExplorer rows={rows} />
      </section>
    </div>
  );
}
