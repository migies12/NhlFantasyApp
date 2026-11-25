import { getLineup, isLeagueError, profilesFor, teamRoster, teamSeasonLog } from "@nhl/league";
import { LineupEditor } from "@/components/league/LineupEditor";
import { Avatar, TeamLogo } from "@/components/Avatar";
import { TeamBrandingEditor } from "@/components/league/TeamBrandingEditor";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cardCls } from "@/components/ui";
import { requireDb } from "@/lib/leagues";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function TeamPage({ params, searchParams }: { params: Promise<{ id: string; teamId: string }>; searchParams: Promise<{ day?: string }> }) {
  const { id, teamId } = await params;
  const { day } = await searchParams;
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
  return (
    <div className="max-w-4xl space-y-4">
      <div>
        <Link href={`/leagues/${id}`} className="text-sm text-[var(--text-secondary)] hover:underline">← {r.league.name}</Link>
        <div className="mt-1 flex flex-wrap items-center gap-4">
          <TeamLogo name={r.team.name} abbrev={r.team.abbrev} src={r.team.logoUrl} accent={manager?.accentColor} size={64} />
          <div className="flex-1">
            <h1 className="text-2xl font-semibold tracking-tight">{r.team.name}{r.team.abbrev ? <span className="ml-2 text-base font-normal text-[var(--text-secondary)]">{r.team.abbrev}</span> : null}</h1>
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
      {r.players.length === 0 ? (
        <section className={cardCls}><p className="text-sm text-[var(--text-secondary)]">No players yet. Rosters fill during the draft.</p></section>
      ) : (
        <LineupEditor view={lineup} basePath={`/leagues/${id}/teams/${teamId}`} canDrop={canDrop} waiverDays={r.league.waiverDays} leagueId={id} />
      )}
    </div>
  );
}
