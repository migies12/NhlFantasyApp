import { getLeagueView, getLineup, getMatchup, getStandings, isLeagueError, weekPlanner, profilesFor, teamDays, teamRoster, teamSeasonLog } from "@nhl/league";
import { CentreIce, iceFromMatchup } from "@/components/league/CentreIce";
import { LineupEditor } from "@/components/league/LineupEditor";
import { LiveNote, LiveRefresh } from "@/components/LiveScores";
import { WeekPlanner } from "@/components/league/WeekPlanner";
import { Avatar, TeamLogo } from "@/components/Avatar";
import { TeamBrandingEditor } from "@/components/league/TeamBrandingEditor";
import Link from "next/link";
import { notFound } from "next/navigation";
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
  // Centre ice: this team's current (or next) matchup, seen from this team.
  const inSeason = r.league.status === "active" || r.league.status === "complete";
  const current = inSeason ? log.find((g) => g.result == null) ?? null : null;
  const [matchup, standings] = current
    ? await Promise.all([getMatchup(db, id, current.matchupId, user.id).catch(() => null), getStandings(db, id, user.id).catch(() => null)])
    : [null, null];
  const ice = matchup ? iceFromMatchup(matchup, teamId, standings) : null;
  // Fantasy points per player for the lineup day (days up to today).
  const pointsDay = inSeason && lineup.day <= lineup.today ? (await teamDays(db, id, [teamId], lineup.day, lineup.day)).get(teamId)?.get(lineup.day) ?? null : null;
  const dayPoints = pointsDay ? Object.fromEntries(pointsDay.breakdown.map((b) => [b.playerId, b.points])) : null;
  const record = log.filter((g) => g.result);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <TeamLogo name={r.team.name} abbrev={r.team.abbrev} src={r.team.logoUrl} accent={manager?.accentColor} size={ice ? 44 : 60} />
        <div className="min-w-0 flex-1">
          <h1 className={ice ? "font-display text-[24px] font-black leading-none sm:text-[28px]" : "page-title"}>
            {r.team.name}
            {r.team.abbrev ? <span className="ml-2 font-sans text-base font-semibold text-[var(--ink-2)]">{r.team.abbrev}</span> : null}
          </h1>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 text-sm text-[var(--ink-2)]">
            {manager && (
              <span className="flex items-center gap-2">
                <Avatar name={manager.name} src={manager.imageUrl} accent={manager.accentColor} size={20} />
                {manager.name}
                {manager.favoriteTeam ? `, ${manager.favoriteTeam.name} fan` : ""}
              </span>
            )}
            {r.team.motto && <span className="italic">&ldquo;{r.team.motto}&rdquo;</span>}
            {!r.team.motto && manager?.tagline && <span className="italic">&ldquo;{manager.tagline}&rdquo;</span>}
          </p>
        </div>
        {r.canEdit && <TeamBrandingEditor leagueId={id} team={r.team} accent={manager?.accentColor} />}
        {!r.canEdit && r.league.status === "active" && <Link href={`/leagues/${id}/trades?with=${teamId}`} className="btn">Propose a trade</Link>}
      </div>

      {/* Today's points and scores keep moving during games (unsaved lineup moves are kept). */}
      {ice?.live && matchup && lineup.day === lineup.today && <LiveRefresh info={matchup.live} />}
      {ice && matchup && (
        <CentreIce
          {...ice}
          href={`/leagues/${id}/matchups/${matchup.id}`}
          label={`${ice.week} matchup. Open the full matchup`}
          foot={<><Link href={`/leagues/${id}/matchups/${matchup.id}`} className="link font-semibold">Full matchup</Link>{ice.live && <LiveNote info={matchup.live} />}</>}
        />
      )}

      {r.players.length > 0 && (
        <nav className="tabs" aria-label="Roster view">
          <Link href={viewHref("lineup")} className="tab" aria-current={!showStats && !showWeek ? "page" : undefined} scroll={false}>Lineup</Link>
          <Link href={viewHref("week")} className="tab" aria-current={showWeek ? "page" : undefined} scroll={false}>Games this week</Link>
          <Link href={viewHref("stats")} className="tab" aria-current={showStats ? "page" : undefined} scroll={false}>Player stats</Link>
        </nav>
      )}
      {r.players.length === 0 ? (
        <section className="panel"><p className="text-[var(--ink-2)]">No players yet. Rosters fill during the draft.</p></section>
      ) : (
        !showStats && !showWeek && <LineupEditor view={lineup} basePath={`/leagues/${id}/teams/${teamId}`} canDrop={canDrop} waiverDays={r.league.waiverDays} leagueId={id} dayPoints={dayPoints} />
      )}
      {planner && <WeekPlanner view={planner} leagueId={id} />}
      {stats && (
        <section id="stats" className="space-y-3">
          <p className="text-sm text-[var(--ink-2)]">{windowLabel(stats.window)}. Compare players before setting the lineup. Fantasy points use this league&rsquo;s scoring.</p>
          <SkaterExplorer rows={skaters} onlyIds={ids} compact scoring={leagueRules} filters={<StatFilters options={stats.options} value={stats.value} day={null} showDay={false} />} />
          {hasGoalies && <GoalieExplorer rows={goalies} onlyIds={ids} scoring={leagueRules} />}
        </section>
      )}
      {record.length > 0 && (
        <details className="panel">
          <summary className="cursor-pointer font-display text-[21px] font-extrabold">
            Season results <span className="font-sans text-base font-semibold text-[var(--ink-2)]">{record.filter((g) => g.result === "W").length}-{record.filter((g) => g.result === "L").length}-{record.filter((g) => g.result === "T").length}</span>
          </summary>
          <div className="table-wrap mt-3">
            <table className="stat-table">
              <thead><tr><th>Week</th><th>Opponent</th><th className="r">Score</th><th>Result</th><th /></tr></thead>
              <tbody>
                {log.map((g) => (
                  <tr key={g.matchupId}>
                    <td className="text-[var(--ink-2)]">{g.kind === "playoff" ? "Playoffs, " : ""}Week {g.week}</td>
                    <td>{g.opponent ? <>vs {g.opponent.name}</> : "Bye"}</td>
                    <td className="r">{g.points == null ? "" : `${g.points.toFixed(1)} – ${g.opponentPoints == null ? "–" : g.opponentPoints.toFixed(1)}`}</td>
                    <td className={`font-semibold ${g.result === "W" ? "text-win" : ""}`}>{g.result ?? <span className="font-normal text-[var(--ink-3)]">–</span>}</td>
                    <td className="r"><Link href={`/leagues/${id}/matchups/${g.matchupId}`} className="link">Matchup</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </div>
  );
}
