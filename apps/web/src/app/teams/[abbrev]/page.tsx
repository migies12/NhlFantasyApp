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
      <div
        className="relative flex flex-wrap items-center gap-5 overflow-hidden rounded-2xl border border-[var(--grid)] bg-[var(--surface-1)] p-5"
        style={{ backgroundImage: `linear-gradient(100deg, color-mix(in srgb, ${teamColor(team.abbrev)} 16%, transparent), transparent 55%)` }}
      >
        <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1.5" style={{ background: teamColor(team.abbrev) }} />
        <TeamLogo src={team.logoUrl} size={80} className="h-20 w-20 drop-shadow-sm" />
        <div className="mr-auto">
          <p className="font-display text-lg font-semibold text-[var(--text-secondary)]">{team.division ? `${team.division} Division` : team.conference} {seasonLabel(season)}</p>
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
