import { goalieSeasonTable, skaterSeasonTable } from "@nhl/db";
import { championOf, getLeagueView, getScoreboard, getStandings, goalieStatLine, isLeagueError, listInvites, positionLabel, withEligibility } from "@nhl/league";
import { rankByFantasyPoints, SCORABLE_STATS, SCORING_SECTIONS } from "@nhl/stats";
import Link from "next/link";
import { notFound } from "next/navigation";
import { InvitePanel } from "@/components/league/InvitePanel";
import { StandingsTable } from "@/components/league/StandingsTable";
import { Avatar, TeamLogo } from "@/components/Avatar";
import { cardCls } from "@/components/ui";
import { skaterLine } from "@/lib/fantasy";
import { requireDb } from "@/lib/leagues";
import { requestOrigin, requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

async function loadView(id: string, userId: string) {
  try {
    return await getLeagueView(requireDb(), id, userId);
  } catch (e) {
    if (isLeagueError(e) && e.code === "not_found") notFound();
    throw e;
  }
}

export default async function LeaguePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser(`/leagues/${id}`);
  const db = requireDb();
  const view = await loadView(id, user.id);
  const { league, teams, permissions, scoring } = view;
  const invites = permissions.manageInvites ? await listInvites(db, id, user.id) : [];
  const rules = scoring?.rules ?? {};
  const top = rankByFantasyPoints(
    (await withEligibility(db, await skaterSeasonTable(db, league.season))).map((r) => ({ ...r, line: skaterLine(r) })),
    rules,
  ).slice(0, 25);
  const topGoalies = rankByFantasyPoints(
    (await goalieSeasonTable(db, league.season)).map((r) => ({ ...r, line: goalieStatLine(r) })),
    rules,
  ).slice(0, 10);
  const board = league.status === "active" || league.status === "complete" ? await getScoreboard(db, id, user.id) : null;
  const standings = board?.week ? await getStandings(db, id, user.id) : null;
  const championId = league.status === "complete" ? await championOf(db, id) : null;
  const champion = championId ? teams.find((t) => t.id === championId) ?? null : null;
  const myMatchup = board?.matchups.find((m) => m.home?.mine || m.away?.mine) ?? null;

  return (
    <div className="max-w-5xl space-y-6">
      {champion && (
        <Link href={`/leagues/${id}/playoffs`} className={`${cardCls} flex items-center gap-3 border-2 border-[var(--action)]`}>
          <span className="text-2xl" aria-hidden>🏆</span>
          <span className="font-display text-lg font-bold">{champion.name} won the league</span>
        </Link>
      )}
      {myMatchup && board?.week && (() => {
        const hp = myMatchup.homePoints, ap = myMatchup.awayPoints ?? 0;
        const live = !board.week.final && board.today >= board.week.start;
        return (
          <Link href={`/leagues/${id}/matchups/${myMatchup.id}`} className="block rounded-[18px] border border-[var(--grid)] bg-gradient-to-b from-[var(--surface-2)] to-[var(--surface-1)] p-4 hover:border-[var(--text-muted)] sm:p-5">
            <div className="flex items-center justify-between gap-2 text-sm text-[var(--text-secondary)]">
              {board.week.final ? <span className="badge badge-soft">Final</span> : live ? <span className="live-pill"><span className="live-dot" />Live</span> : <span className="badge badge-soft">Up next</span>}
              <span>Your {board.week.kind === "playoff" ? "playoff " : ""}matchup, week {board.week.week}</span>
            </div>
            <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
              <span className="flex min-w-0 items-center gap-3">
                {myMatchup.home && <TeamLogo name={myMatchup.home.name} abbrev={myMatchup.home.abbrev} src={myMatchup.home.logoUrl} size={44} />}
                <span className="truncate font-display text-xl font-bold">{myMatchup.home?.name}</span>
              </span>
              <span className="score flex items-center gap-2 text-4xl sm:text-5xl">
                <span className={ap > hp ? "text-[var(--text-muted)]" : ""}>{hp.toFixed(1)}</span>
                <span className="text-lg text-[var(--text-muted)]">–</span>
                <span className={hp > ap ? "text-[var(--text-muted)]" : ""}>{myMatchup.awayPoints == null ? "–" : ap.toFixed(1)}</span>
              </span>
              <span className="flex min-w-0 flex-row-reverse items-center gap-3 text-right">
                {myMatchup.away && <TeamLogo name={myMatchup.away.name} abbrev={myMatchup.away.abbrev} src={myMatchup.away.logoUrl} size={44} />}
                <span className="truncate font-display text-xl font-bold">{myMatchup.away?.name ?? "Bye"}</span>
              </span>
            </div>
            {myMatchup.projection && (
              <p className="mt-2 text-center text-sm text-[var(--text-secondary)]">
                Projected <span className="num font-semibold text-[var(--text-primary)]">{myMatchup.projection.projected[0].toFixed(1)} – {myMatchup.projection.projected[1].toFixed(1)}</span>
                {" · "}win chance <span className="num font-semibold text-[var(--text-primary)]">{Math.round(100 * (myMatchup.home?.mine ? myMatchup.projection.winChance : 1 - myMatchup.projection.winChance))}%</span> for you
              </p>
            )}
          </Link>
        );
      })()}

      {standings && board?.week && (
        <section>
          <div className="mb-2 flex items-baseline justify-between gap-3">
            <h2 className="section-title">Standings</h2>
            <Link href={`/leagues/${id}/standings`} className="text-sm text-[var(--blue)] hover:underline">Full standings →</Link>
          </div>
          <StandingsTable leagueId={id} data={standings} />
        </section>
      )}

      {/* Once the season runs, the standings above list every team, so the plain team list would repeat them. */}
      <div className={standings ? "" : "grid gap-6 md:grid-cols-2"}>
        {!standings && (
        <section className={cardCls}>
          <h2 className="section-title mb-3">Teams</h2>
          <ol className="space-y-2 text-sm">
            {teams.map((t, i) => (
              <li key={t.id} className="flex items-center gap-3">
                <span className="num w-5 text-[var(--text-secondary)]">{i + 1}</span>
                <TeamLogo name={t.name} abbrev={t.abbrev} src={t.logoUrl} accent={t.manager?.accentColor} size={36} />
                <span className="min-w-0 flex-1">
                  <Link href={`/leagues/${id}/teams/${t.id}`} className="font-medium hover:underline">{t.name}</Link>
                  {t.mine && <span className="ml-2 text-xs text-[var(--text-secondary)]">your team</span>}
                  <span className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                    {t.manager && <Avatar name={t.manager.name} src={t.manager.imageUrl} accent={t.manager.accentColor} size={16} />}
                    <span className="truncate">
                      {t.managerName ?? "No manager"}
                      {t.manager?.tagline ? <span className="italic"> · &ldquo;{t.manager.tagline}&rdquo;</span> : null}
                    </span>
                  </span>
                </span>
              </li>
            ))}
            {Array.from({ length: league.settings.maxTeams - teams.length }, (_, i) => (
              <li key={`open-${i}`} className="flex gap-3 text-[var(--text-secondary)]">
                <span className="num w-5">{teams.length + i + 1}</span><span>Open spot</span>
              </li>
            ))}
          </ol>
        </section>
        )}

        <section className={cardCls}>
          <h2 className="section-title mb-1">Scoring</h2>
          <p className="mb-3 text-xs text-[var(--text-secondary)]">
            In effect since {scoring?.effectiveFrom ?? "–"}
            {view.scoringVersions.length > 1 ? ` · ${view.scoringVersions.length} versions this season` : ""}
          </p>
          <div className="space-y-3">
            {SCORING_SECTIONS.map((section) => {
              const set = section.stats.filter((k) => rules[k] !== undefined);
              return (
                <div key={section.id}>
                  <h3 className="mb-1 text-sm font-semibold">{section.label}</h3>
                  {set.length === 0 ? (
                    <p className="text-sm text-[var(--text-secondary)]">Nothing scores yet.</p>
                  ) : (
                    <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm">
                      {set.map((k) => (
                        <div key={k} className="flex justify-between gap-2">
                          <dt>{SCORABLE_STATS[k]}</dt>
                          <dd className="num">{rules[k]! > 0 ? `+${rules[k]}` : rules[k]}</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {permissions.manageInvites && (
        <section className={cardCls}>
          <h2 className="section-title mb-3">Invite friends</h2>
          <InvitePanel leagueId={id} origin={await requestOrigin()} invites={invites} full={teams.length >= league.settings.maxTeams} />
        </section>
      )}

      <section className={cardCls}>
        <h2 className="section-title mb-1">Top skaters with this league&apos;s scoring</h2>
        <p className="mb-3 text-xs text-[var(--text-secondary)]">Season to date, every NHL skater. See the Players page for who&apos;s available.</p>
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase tracking-wide text-[var(--text-muted)]">
            <tr><th className="py-1 font-normal">#</th><th className="font-normal">Player</th><th className="font-normal">Pos</th><th className="font-normal">Team</th><th className="text-right font-normal">GP</th><th className="text-right font-normal">FPTS</th><th className="text-right font-normal">FPTS/GP</th></tr>
          </thead>
          <tbody>
            {top.map((r) => (
              <tr key={r.playerId} className="border-t border-[var(--grid)]">
                <td className="num py-1.5 text-[var(--text-secondary)]">{r.rank}</td>
                <td><Link href={`/players/${r.playerId}`} className="hover:underline">{r.name}</Link></td>
                <td>{positionLabel(r.position)}</td>
                <td>{r.team ?? "–"}</td>
                <td className="num text-right">{r.gp}</td>
                <td className="num text-right font-medium">{r.fantasyPoints.toFixed(1)}</td>
                <td className="num text-right">{r.gp ? (r.fantasyPoints / r.gp).toFixed(2) : "–"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className={cardCls}>
        <h2 className="section-title mb-1">Top goalies with this league&apos;s scoring</h2>
        <p className="mb-3 text-xs text-[var(--text-secondary)]">Season to date. Goalies score only on the goalie section of your scoring.</p>
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase tracking-wide text-[var(--text-muted)]">
            <tr><th className="py-1 font-normal">#</th><th className="font-normal">Goalie</th><th className="font-normal">Team</th><th className="text-right font-normal">GP</th><th className="text-right font-normal">W</th><th className="text-right font-normal">SV%</th><th className="text-right font-normal">FPTS</th><th className="text-right font-normal">FPTS/GP</th></tr>
          </thead>
          <tbody>
            {topGoalies.map((r) => (
              <tr key={r.playerId} className="border-t border-[var(--grid)]">
                <td className="num py-1.5 text-[var(--text-secondary)]">{r.rank}</td>
                <td><Link href={`/players/${r.playerId}`} className="hover:underline">{r.name}</Link></td>
                <td>{r.team ?? "–"}</td>
                <td className="num text-right">{r.gp}</td>
                <td className="num text-right">{r.wins}</td>
                <td className="num text-right">{r.shotsAgainst ? (r.saves / r.shotsAgainst).toFixed(3).replace(/^0/, "") : "–"}</td>
                <td className="num text-right font-medium">{r.fantasyPoints.toFixed(1)}</td>
                <td className="num text-right">{r.gp ? (r.fantasyPoints / r.gp).toFixed(2) : "–"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
