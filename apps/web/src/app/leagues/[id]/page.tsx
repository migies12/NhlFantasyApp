import { goalieSeasonTable, skaterSeasonTable } from "@nhl/db";
import { championOf, getLeagueView, getMatchup, getScoreboard, getStandings, goalieStatLine, isLeagueError, listInvites, positionLabel, withEligibility } from "@nhl/league";
import { rankByFantasyPoints, SCORABLE_STATS, SCORING_SECTIONS } from "@nhl/stats";
import Link from "next/link";
import { notFound } from "next/navigation";
import { InvitePanel } from "@/components/league/InvitePanel";
import { StandingsTable } from "@/components/league/StandingsTable";
import { CentreIce, iceFromMatchup } from "@/components/league/CentreIce";
import { LiveNote, LiveRefresh } from "@/components/LiveScores";
import { Avatar, TeamLogo } from "@/components/Avatar";
import { cardCls } from "@/components/ui";
import { skaterLine } from "@/lib/fantasy";
import { requireDb } from "@/lib/leagues";
import { requestOrigin, requireUser } from "@/lib/session";
import { InjuryTag } from "@/components/Injury";
import { NewsButton } from "@/components/PlayerNews";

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
  const myTeamId = teams.find((t) => t.mine)?.id ?? null;
  const full = myMatchup ? await getMatchup(db, id, myMatchup.id, user.id).catch(() => null) : null;
  const ice = full ? iceFromMatchup(full, myTeamId, standings) : null;

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      {champion && (
        <Link href={`/leagues/${id}/playoffs`} className="notice flex items-center gap-3 !border-l-[var(--gold)]">
          <span className="text-2xl" aria-hidden>🏆</span>
          <span className="font-display text-2xl font-black">{champion.name} won the league</span>
        </Link>
      )}
      {ice && full && (
        <section className="space-y-3">
          <h2 className="section-title">Your {full.week.kind === "playoff" ? "playoff " : ""}matchup</h2>
          {ice.live && <LiveRefresh info={full.live} />}
          <CentreIce {...ice} href={`/leagues/${id}/matchups/${full.id}`} label={`${ice.week} matchup. Open the full matchup`} foot={ice.live ? <LiveNote info={full.live} /> : undefined} />
        </section>
      )}

      {standings && board?.week && (
        <section>
          <div className="mb-2 flex items-baseline justify-between gap-3">
            <h2 className="section-title">Standings</h2>
            <Link href={`/leagues/${id}/standings`} className="link text-sm font-semibold">Full standings</Link>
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
                <span className="num w-5 text-[var(--ink-2)]">{i + 1}</span>
                <TeamLogo name={t.name} abbrev={t.abbrev} src={t.logoUrl} accent={t.manager?.accentColor} size={36} />
                <span className="min-w-0 flex-1">
                  <Link href={`/leagues/${id}/teams/${t.id}`} className="font-medium hover:underline">{t.name}</Link>
                  {t.mine && <span className="ml-2 text-xs text-[var(--ink-2)]">your team</span>}
                  <span className="flex items-center gap-1.5 text-xs text-[var(--ink-2)]">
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
              <li key={`open-${i}`} className="flex gap-3 text-[var(--ink-2)]">
                <span className="num w-5">{teams.length + i + 1}</span><span>Open spot</span>
              </li>
            ))}
          </ol>
        </section>
        )}

        <section className={cardCls}>
          <h2 className="section-title mb-1">Scoring</h2>
          <p className="mb-3 text-xs text-[var(--ink-2)]">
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
                    <p className="text-sm text-[var(--ink-2)]">Nothing scores yet.</p>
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
        <p className="mb-3 text-xs text-[var(--ink-2)]">Season to date, every NHL skater. See the Players page for who&apos;s available.</p>
        <div className="table-wrap"><table className="stat-table">
          <thead>
            <tr><th className="r">#</th><th>Player</th><th title="Position">Pos</th><th>Team</th><th className="r" title="Games played">GP</th><th className="r" title="Fantasy points">FPTS</th><th className="r" title="Fantasy points per game">FP/G</th></tr>
          </thead>
          <tbody>
            {top.map((r) => (
              <tr key={r.playerId}>
                <td className="r text-[var(--ink-3)]">{r.rank}</td>
                <td><Link href={`/players/${r.playerId}`} className="player-name-sm hover:underline">{r.name}</Link><InjuryTag playerId={r.playerId} /><NewsButton playerId={r.playerId} name={r.name} /></td>
                <td>{positionLabel(r.position)}</td>
                <td>{r.team ?? "–"}</td>
                <td className="r">{r.gp}</td>
                <td className="r font-semibold">{r.fantasyPoints.toFixed(1)}</td>
                <td className="r">{r.gp ? (r.fantasyPoints / r.gp).toFixed(2) : "–"}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </section>

      <section className={cardCls}>
        <h2 className="section-title mb-1">Top goalies with this league&apos;s scoring</h2>
        <p className="mb-3 text-xs text-[var(--ink-2)]">Season to date. Goalies score only on the goalie section of your scoring.</p>
        <div className="table-wrap"><table className="stat-table">
          <thead>
            <tr><th className="r">#</th><th>Goalie</th><th>Team</th><th className="r" title="Games played">GP</th><th className="r" title="Wins">W</th><th className="r" title="Save percentage">SV%</th><th className="r" title="Fantasy points">FPTS</th><th className="r" title="Fantasy points per game">FP/G</th></tr>
          </thead>
          <tbody>
            {topGoalies.map((r) => (
              <tr key={r.playerId}>
                <td className="r text-[var(--ink-3)]">{r.rank}</td>
                <td><Link href={`/players/${r.playerId}`} className="player-name-sm hover:underline">{r.name}</Link><InjuryTag playerId={r.playerId} /><NewsButton playerId={r.playerId} name={r.name} /></td>
                <td>{r.team ?? "–"}</td>
                <td className="r">{r.gp}</td>
                <td className="r">{r.wins}</td>
                <td className="r">{r.shotsAgainst ? (r.saves / r.shotsAgainst).toFixed(3).replace(/^0/, "") : "–"}</td>
                <td className="r font-semibold">{r.fantasyPoints.toFixed(1)}</td>
                <td className="r">{r.gp ? (r.fantasyPoints / r.gp).toFixed(2) : "–"}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </section>
    </div>
  );
}
