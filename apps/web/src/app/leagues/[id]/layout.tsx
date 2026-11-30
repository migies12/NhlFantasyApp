import { getLeagueView, isLeagueError } from "@nhl/league";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LeagueTabs } from "@/components/league/LeagueTabs";
import { seasonLabel } from "@/lib/db";
import { requireDb } from "@/lib/leagues";
import { requireUser } from "@/lib/session";

/** Every league page shares this bar: the league's name and its section tabs. */
export default async function LeagueLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser(`/leagues/${id}`);
  let view;
  try {
    view = await getLeagueView(requireDb(), id, user.id);
  } catch (e) {
    if (isLeagueError(e) && e.code === "not_found") notFound();
    throw e;
  }
  const { league, teams, permissions } = view;
  const commissioner = view.members.find((m) => m.role === "commissioner");
  const status = league.status === "drafting" ? "Drafting" : league.status === "setup" ? "Setting up" : league.status === "complete" ? "Season over" : "In season";

  return (
    <div className="space-y-7">
      <div>
        <div className="flex flex-wrap items-baseline gap-x-3.5 gap-y-1 text-sm text-[var(--ink-2)]">
          <Link href="/leagues" className="crumb">My Teams</Link>
          <span className="text-[var(--ink-3)]" aria-hidden>/</span>
          <Link href={`/leagues/${id}`} className="text-[15px] font-bold text-[var(--ink)] hover:underline">{league.name}</Link>
          <span>
            {seasonLabel(league.season)} season, {teams.length} of {league.settings.maxTeams} teams, run by {commissioner?.name ?? "nobody yet"}
          </span>
          <span className={`badge ${league.status === "drafting" ? "badge-live" : "badge-soft"}`}>{status}</span>
        </div>
        <div className="mt-2.5">
          <LeagueTabs leagueId={id} canEditSettings={permissions.editSettings} draftLive={league.status === "drafting"} myTeamId={teams.find((t) => t.mine)?.id ?? null} />
        </div>
      </div>
      {children}
    </div>
  );
}
