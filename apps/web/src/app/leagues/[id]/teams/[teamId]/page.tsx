import { getLeagueView, getLineup, isLeagueError, weekPlanner, profilesFor, teamRoster, teamSeasonLog } from "@nhl/league";
import { LineupEditor } from "@/components/league/LineupEditor";
import { WeekPlanner } from "@/components/league/WeekPlanner";
import { Avatar, TeamLogo } from "@/components/Avatar";
import { TeamBrandingEditor } from "@/components/league/TeamBrandingEditor";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cardCls } from "@/components/ui";
import { GoalieExplorer } from "@/components/GoalieExplorer";
import { SkaterExplorer } from "@/components/SkaterExplorer";
import { StatFilters } from "@/components/StatFilters";
import { readStatWindow, windowGoalies, windowLabel, windowSkaters } from "@/lib/statWindow";
import { requireDb } from "@/lib/leagues";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function TeamPage({ params, searchParams }: { params: Promise<{ id: string; teamId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { id, teamId } = await params;
  const sp = await searchParams;
  const day = typeof sp.day === "string" ? sp.day : undefined;
  const user = await requireUser(`/leagues/${id}/teams/${teamId}`);
  const r = await teamRoster(requireDb(), teamId, user.id).catch((e) => {
    if (isLeagueError(e) && e.code === "not_found") notFound();
    throw e;
  });
  if (r.team.leagueId !== id) notFound();
  const manager = r.team.managerUserId ? (await profilesFor(requireDb(), [r.team.managerUserId])).get(r.team.managerUserId) ?? null : null;
  const canDrop = r.team.managerUserId === user.id && r.league.status === "active";
  const lineup = await getLineup(requireDb(), teamId, user.id, day);
  const log = await teamSeasonLog(requireDb(), id, teamId, user.id);
  // Player stats for this roster with the same windows as the Players page, to compare for start/sit.
  const db = requireDb();
  const ids = r.players.map((p) => p.playerId);
  const showStats = sp.view === "stats" && ids.length > 0;
  const showWeek = sp.view === "week" && ids.length > 0;
  const base = `/leagues/${id}/teams/${teamId}`;
  const viewHref = (v: "lineup" | "week" | "stats") => {
    const q = new URLSearchParams();
    if (day) q.set("day", day);
    if (v === "week") q.set("view", "week");
    if (v === "stats") {
      q.set("view", "stats");
      if (typeof sp.stats === "string") q.set("stats", sp.stats);
    }
    const qs = q.toString();
    return qs ? `${base}?${qs}` : base;
  };
  const hasGoalies = r.players.some((p) => p.position === "G");
  const stats = showStats ? await readStatWindow(db, sp) : null;
  const planner = showWeek ? await weekPlanner(db, teamId, user.id) : null;
  const leagueRules = stats ? ((await getLeagueView(db, id, user.id)).scoring?.rules ?? {}) : {};
  const [skaters, goalies] = stats ? await Promise.all([windowSkaters(db, stats.window), hasGoalies ? windowGoalies(db, stats.window) : []]) : [[], []];
  return (
    <div className={`${showStats || showWeek ? "" : "max-w-4xl"} space-y-4`}>
      <div>
        <div className="mt-1 flex flex-wrap items-center gap-4">
          <TeamLogo name={r.team.name} abbrev={r.team.abbrev} src={r.team.logoUrl} accent={manager?.accentColor} size={64} />
          <div className="flex-1">
            <h1 className="page-title">{r.team.name}{r.team.abbrev ? <span className="ml-2 text-base font-normal text-[var(--text-secondary)]">{r.team.abbrev}</span> : null}</h1>
            {r.team.motto && <p className="text-sm italic">&ldquo;{r.team.motto}&rdquo;</p>}
            {manager && (
              <p className="mt-1 flex items-center gap-2 text-sm text-[var(--text-secondary)]">
                <Avatar name={manager.name} src={manager.imageUrl} accent={manager.accentColor} size={22} />
                {manager.name}
                {manager.favoriteTeam ? ` · ${manager.favoriteTeam.name} fan` : ""}
                {manager.tagline ? <span className="italic"> · &ldquo;{manager.tagline}&rdquo;</span> : null}
              </p>
            )}
          </div>
          {r.canEdit && <TeamBrandingEditor leagueId={id} team={r.team} accent={manager?.accentColor} />}
          {!r.canEdit && r.league.status === "active" && <Link href={`/leagues/${id}/trades?with=${teamId}`} className="btn btn-primary">Propose a trade</Link>}
        </div>
      </div>
      {log.length > 0 && (
        <details className={cardCls}>
          <summary className="cursor-pointer font-semibold">Season results ({log.filter((g) => g.result === "W").length}-{log.filter((g) => g.result === "L").length}-{log.filter((g) => g.result === "T").length})</summary>
          <table className="mt-3 w-full text-sm">
            <tbody>
              {log.map((g) => (
                <tr key={g.matchupId} className="border-t border-[var(--grid)]">
                  <td className="py-1.5 text-[var(--text-secondary)]">{g.kind === "playoff" ? "Playoffs, " : ""}Week {g.week}</td>
                  <td>{g.opponent ? <>vs {g.opponent.name}</> : "Bye"}</td>
                  <td className="tabular-nums">{g.points == null ? "" : `${g.points.toFixed(1)} – ${g.opponentPoints == null ? "–" : g.opponentPoints.toFixed(1)}`}</td>
                  <td className="font-semibold">{g.result ?? <span className="font-normal text-[var(--text-secondary)]">—</span>}</td>
                  <td className="text-right"><Link href={`/leagues/${id}/matchups/${g.matchupId}`} className="underline">Matchup</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
      {r.players.length > 0 && (
        <nav className="tabs" aria-label="Roster view">
          <Link href={viewHref("lineup")} className="tab" aria-current={!showStats && !showWeek ? "page" : undefined} scroll={false}>Lineup</Link>
          <Link href={viewHref("week")} className="tab" aria-current={showWeek ? "page" : undefined} scroll={false}>Games this week</Link>
          <Link href={viewHref("stats")} className="tab" aria-current={showStats ? "page" : undefined} scroll={false}>Player stats</Link>
        </nav>
      )}
      {r.players.length === 0 ? (
        <section className={cardCls}><p className="text-sm text-[var(--text-secondary)]">No players yet. Rosters fill during the draft.</p></section>
      ) : (
        !showStats && !showWeek && <LineupEditor view={lineup} basePath={`/leagues/${id}/teams/${teamId}`} canDrop={canDrop} waiverDays={r.league.waiverDays} leagueId={id} />
      )}
      {planner && <WeekPlanner view={planner} leagueId={id} />}
      {stats && (
        <section id="stats" className="space-y-3">
          <div>
            <p className="text-sm text-[var(--text-secondary)]">{windowLabel(stats.window)}. Compare players before setting the lineup. Fantasy points use this league&rsquo;s scoring.</p>
          </div>
          <SkaterExplorer rows={skaters} onlyIds={ids} compact scoring={leagueRules} filters={<StatFilters options={stats.options} value={stats.value} day={null} showDay={false} />} />
          {hasGoalies && <GoalieExplorer rows={goalies} onlyIds={ids} scoring={leagueRules} />}
        </section>
      )}
    </div>
  );
}
