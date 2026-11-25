import { goalieSeasonTable, skaterSeasonTable } from "@nhl/db";
import { championOf, getLeagueView, getScoreboard, getStandings, goalieStatLine, isLeagueError, listInvites } from "@nhl/league";
import { rankByFantasyPoints, SCORABLE_STATS, SCORING_SECTIONS } from "@nhl/stats";
import Link from "next/link";
import { notFound } from "next/navigation";
import { InvitePanel } from "@/components/league/InvitePanel";
import { StandingsTable } from "@/components/league/StandingsTable";
import { Avatar, TeamLogo } from "@/components/Avatar";
import { btnCls, cardCls, primaryBtnCls } from "@/components/ui";
import { seasonLabel } from "@/lib/db";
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
    (await skaterSeasonTable(db, league.season)).map((r) => ({ ...r, line: skaterLine(r) })),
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
  const commissioner = view.members.find((m) => m.role === "commissioner");

  return (
    <div className="max-w-5xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{league.name}</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            {seasonLabel(league.season)} · {teams.length}/{league.settings.maxTeams} teams · Commissioner: {commissioner?.name ?? "–"}
          </p>
        </div>
        <div className="flex gap-2">
          <Link href={`/leagues/${id}/draft`} className={league.status === "drafting" ? primaryBtnCls : btnCls}>
            {league.status === "drafting" ? "Draft is live: join" : league.status === "setup" ? "Draft room" : "Draft results"}
          </Link>
          <Link href={`/leagues/${id}/scoreboard`} className={btnCls}>Scoreboard</Link>
          <Link href={`/leagues/${id}/standings`} className={btnCls}>Standings</Link>
          <Link href={`/leagues/${id}/playoffs`} className={btnCls}>Playoffs</Link>
          <Link href={`/leagues/${id}/schedule`} className={btnCls}>Schedule</Link>
          <Link href={`/leagues/${id}/players`} className={btnCls}>Players</Link>
          <Link href={`/leagues/${id}/waivers`} className={btnCls}>Waivers</Link>
          {permissions.editSettings && <Link href={`/leagues/${id}/settings`} className={btnCls}>Settings</Link>}
        </div>
      </header>

      {champion && (
        <Link href={`/leagues/${id}/playoffs`} className={`${cardCls} flex items-center gap-3 border-2 border-[var(--series-1)]`}>
          <span className="text-2xl" aria-hidden>🏆</span>
          <span className="font-display text-lg font-bold">{champion.name} won the league</span>
        </Link>
      )}
      {myMatchup && board?.week && (
        <Link href={`/leagues/${id}/matchups/${myMatchup.id}`} className={`${cardCls} flex flex-wrap items-center gap-4 hover:border-[var(--text-secondary)]`}>
          <span className="text-sm font-semibold text-[var(--text-secondary)]">{board.week.kind === "playoff" ? "Playoffs, " : ""}Week {board.week.week}{board.week.final ? " · Final" : board.today < board.week.start ? " · Up next" : " · Live"}</span>
          <span className="flex flex-1 items-center justify-center gap-4 font-display text-xl font-bold">
            <span className="truncate">{myMatchup.home?.name}</span>
            <span className="tabular-nums">{myMatchup.homePoints.toFixed(1)} – {myMatchup.awayPoints == null ? "–" : myMatchup.awayPoints.toFixed(1)}</span>
            <span className="truncate">{myMatchup.away?.name ?? "Bye"}</span>
          </span>
          <span className="text-sm underline">Open matchup</span>
        </Link>
      )}

      {standings && board?.week && (
        <section>
          <h2 className="mb-2 font-semibold">Standings</h2>
          <StandingsTable leagueId={id} data={standings} />
        </section>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        <section className={cardCls}>
          <h2 className="mb-3 font-semibold">Teams</h2>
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

        <section className={cardCls}>
          <h2 className="mb-1 font-semibold">Scoring</h2>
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
          <h2 className="mb-3 font-semibold">Invite friends</h2>
          <InvitePanel leagueId={id} origin={await requestOrigin()} invites={invites} full={teams.length >= league.settings.maxTeams} />
        </section>
      )}

      <section className={cardCls}>
        <h2 className="mb-1 font-semibold">Top skaters with this league&apos;s scoring</h2>
        <p className="mb-3 text-xs text-[var(--text-secondary)]">Season to date, every NHL skater. See the Players page for who&apos;s available.</p>
        <table className="w-full text-sm">
          <thead className="text-left text-[var(--text-secondary)]">
            <tr><th className="py-1 font-normal">#</th><th className="font-normal">Player</th><th className="font-normal">Pos</th><th className="font-normal">Team</th><th className="text-right font-normal">GP</th><th className="text-right font-normal">FPTS</th><th className="text-right font-normal">FPTS/GP</th></tr>
          </thead>
          <tbody>
            {top.map((r) => (
              <tr key={r.playerId} className="border-t border-[var(--grid)]">
                <td className="num py-1.5 text-[var(--text-secondary)]">{r.rank}</td>
                <td><Link href={`/players/${r.playerId}`} className="hover:underline">{r.name}</Link></td>
                <td>{r.position}</td>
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
        <h2 className="mb-1 font-semibold">Top goalies with this league&apos;s scoring</h2>
        <p className="mb-3 text-xs text-[var(--text-secondary)]">Season to date. Goalies score only on the goalie section of your scoring.</p>
        <table className="w-full text-sm">
          <thead className="text-left text-[var(--text-secondary)]">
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
