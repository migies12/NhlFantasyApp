import { addDaysIso, getMatchup, isLeagueError, type MatchupView } from "@nhl/league";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AutoRefresh } from "@/components/AutoRefresh";
import { Avatar, TeamLogo } from "@/components/Avatar";
import { PlayerHeadshot } from "@/components/Badges";
import { requireDb } from "@/lib/leagues";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

const fmtDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
const time = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/New_York" });
type Side = NonNullable<MatchupView["home"]>;
const ORDER = ["C", "LW", "RW", "D", "UTIL", "G", "BN", "IR"];

function Lineup({ side }: { side: Side }) {
  const players = [...side.players].sort((a, b) => ORDER.indexOf(a.slot) - ORDER.indexOf(b.slot));
  return (
    <div className="table-wrap">
      <table className="stat-table">
        <thead><tr><th>Slot</th><th>Player</th><th>Game</th><th className="r">Day</th><th className="r">Week</th><th className="r" title="Points expected from games left this week in an active slot (points per game × games left)">Proj</th></tr></thead>
        <tbody>
          {players.map((p) => (
            <tr key={p.playerId} className={p.active ? "" : "opacity-60"}>
              <td><span className="badge badge-soft min-w-9 text-center">{p.slot === "BN" ? "BN" : p.slot}</span></td>
              <td>
                <Link href={`/players/${p.playerId}`} className="flex items-center gap-2 hover:underline">
                  <PlayerHeadshot src={p.headshotUrl} name={p.name} size={30} />
                  <span className="whitespace-nowrap font-semibold">{p.name}</span>
                </Link>
              </td>
              <td className={`whitespace-nowrap text-sm ${p.game?.started && !["OFF", "FINAL"].includes(p.game.state) ? "font-semibold text-[var(--live)]" : "text-[var(--text-secondary)]"}`}>
                {p.game ? `${p.game.home ? "vs" : "@"} ${p.game.opponent} · ${p.game.started ? (p.game.score ? (["OFF", "FINAL"].includes(p.game.state) ? `Final ${p.game.score}` : `Live ${p.game.score}`) : "Started") : p.game.start ? time(p.game.start) : ""}` : "No game"}
              </td>
              <td className={`r font-display text-base font-bold ${(p.dayPoints ?? 0) > 0 ? "text-win" : ""}`}>{p.dayPoints == null ? "–" : p.dayPoints.toFixed(1)}</td>
              <td className="r">{p.weekPoints.toFixed(1)}</td>
              <td className="r text-[var(--text-secondary)]" title={p.gamesLeft ? `${p.gamesLeft} game${p.gamesLeft === 1 ? "" : "s"} left × ${p.fptsPerGame.toFixed(2)} per game` : undefined}>
                {p.gamesLeft ? `+${p.projectedLeft.toFixed(1)}` : "–"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Header({ side, winner, right = false }: { side: Side; winner: boolean; right?: boolean }) {
  return (
    <div className={`flex min-w-0 items-center gap-3 ${right ? "flex-row-reverse text-right" : ""}`}>
      <TeamLogo name={side.name} abbrev={side.abbrev} src={side.logoUrl} accent={side.manager?.accentColor} size={56} />
      <div className="min-w-0">
        <div className="truncate font-display text-xl font-bold leading-tight sm:text-2xl">{side.name}</div>
        {side.manager && (
          <div className={`flex items-center gap-1.5 text-sm text-[var(--text-secondary)] ${right ? "justify-end" : ""}`}>
            <Avatar name={side.manager.name} src={side.manager.imageUrl} accent={side.manager.accentColor} size={18} />
            {side.manager.name}
          </div>
        )}
        {winner && <span className="badge badge-win mt-1">Winner</span>}
      </div>
    </div>
  );
}

const dayTotal = (side: Side | null | undefined) => side?.players.reduce((s, p) => s + (p.dayPoints ?? 0), 0) ?? 0;

export default async function MatchupPage({ params, searchParams }: { params: Promise<{ id: string; matchupId: string }>; searchParams: Promise<{ day?: string }> }) {
  const { id, matchupId } = await params;
  const { day } = await searchParams;
  const user = await requireUser(`/leagues/${id}/matchups/${matchupId}`);
  const m = await getMatchup(requireDb(), id, matchupId, user.id, day).catch((e) => {
    if (isLeagueError(e) && e.code === "not_found") notFound();
    throw e;
  });
  const base = `/leagues/${id}/matchups/${matchupId}`;
  const prev = addDaysIso(m.day, -1), next = addDaysIso(m.day, 1);
  const live = !m.final && m.today >= m.week.start;
  const homePts = m.home?.total ?? 0;
  const awayPts = m.away ? m.away.total : m.vsMedian ? (m.medianPoints ?? 0) : 0;
  const homeLeads = homePts > awayPts, awayLeads = awayPts > homePts;
  const share = m.away && homePts + awayPts > 0 ? (homePts / (homePts + awayPts)) * 100 : null;
  return (
    <div className="space-y-5">
      {!m.final && <AutoRefresh seconds={60} />}
      <Link href={`/leagues/${id}/scoreboard?week=${m.week.week}`} className="crumb">← Week {m.week.week} scoreboard</Link>
      <section className="rounded-[18px] border border-[var(--grid)] bg-gradient-to-b from-[var(--surface-2)] to-[var(--surface-1)] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-[var(--text-secondary)]">
          {m.final ? <span className="badge badge-soft">Final</span> : live ? <span className="live-pill"><span className="live-dot" />Live</span> : <span className="badge badge-soft">Up next</span>}
          <span>{m.week.kind === "playoff" ? "Playoffs, " : ""}Week {m.week.week}, {fmtDay(m.week.start)} – {fmtDay(m.week.end)}{live ? ". Updates every minute" : ""}</span>
        </div>
        <div className="mt-4 grid items-center gap-4 md:grid-cols-[1fr_auto_1fr]">
          {m.home && <Header side={m.home} winner={m.final && m.winnerTeamId === m.home.id} />}
          <div className="score flex items-center justify-center gap-3 text-5xl sm:text-6xl">
            <span className={awayLeads ? "text-[var(--text-muted)]" : ""}>{homePts.toFixed(1)}</span>
            <span className="text-xl font-semibold text-[var(--text-muted)]">–</span>
            <span className={homeLeads ? "text-[var(--text-muted)]" : ""}>{m.away ? awayPts.toFixed(1) : m.vsMedian ? awayPts.toFixed(1) : "Bye"}</span>
          </div>
          {m.away ? <Header side={m.away} winner={m.final && m.winnerTeamId === m.away.id} right /> : <div className="text-center font-display text-xl font-bold text-[var(--text-secondary)] md:text-right">{m.vsMedian ? "League median" : "Bye week"}</div>}
        </div>
        {m.final && m.isTie && <p className="mt-2 text-center text-sm font-semibold text-[var(--text-secondary)]">Tie</p>}
        {m.projection && (m.away || m.vsMedian) && (
          <div className="mt-3 flex flex-wrap items-baseline justify-center gap-x-4 gap-y-1 text-sm text-[var(--text-secondary)]">
            <span title="Points so far plus each player's points per game for every game left in an active slot">
              Projected <span className="num font-semibold text-[var(--text-primary)]">{m.projection.projected[0].toFixed(1)} – {m.projection.projected[1].toFixed(1)}</span>
            </span>
            <span title="Rough chance from the projection and how much single games vary">
              Win chance <span className="num font-semibold text-[var(--text-primary)]">{Math.round(100 * m.projection.winChance)}% – {100 - Math.round(100 * m.projection.winChance)}%</span>
            </span>
          </div>
        )}
        {share != null && (
          <div className="mt-4">
            <div className="flex h-2 gap-[3px] overflow-hidden rounded-full bg-[var(--surface-3)]" aria-hidden>
              <span className="rounded-full bg-[var(--action)]" style={{ width: `${share}%` }} />
              <span className="flex-1 rounded-full bg-[var(--text-muted)]" />
            </div>
            <div className="mt-1 flex justify-between text-xs text-[var(--text-secondary)]"><span>{Math.round(share)}% of points</span><span>{100 - Math.round(share)}%</span></div>
          </div>
        )}
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="chip"><div className="stat-label">{m.home?.name ?? "Home"} today</div><div className="chip-value">{dayTotal(m.home).toFixed(1)}</div></div>
          <div className="chip"><div className="stat-label">{m.away?.name ?? "Opponent"} today</div><div className="chip-value">{m.away ? dayTotal(m.away).toFixed(1) : "–"}</div></div>
          <div className="chip"><div className="stat-label">Games left</div><div className="chip-value">{m.home?.gamesLeft ?? 0} <span className="text-sm font-semibold text-[var(--text-muted)]">vs {m.away?.gamesLeft ?? "–"}</span></div></div>
          <div className="chip"><div className="stat-label">{m.final ? "Margin" : "Lead"}</div><div className={`chip-value truncate ${homePts === awayPts ? "" : "text-win"}`}>{homePts === awayPts ? "Even" : `+${Math.abs(homePts - awayPts).toFixed(1)} ${(homeLeads ? m.home?.abbrev ?? m.home?.name : m.away?.abbrev ?? m.away?.name ?? "Median") ?? ""}`}</div></div>
        </div>
      </section>
      <div className="flex flex-wrap items-center gap-2">
        {prev >= m.week.start ? <Link href={`${base}?day=${prev}`} className="btn btn-sm" aria-label="Previous day">←</Link> : <span className="btn btn-sm opacity-40" aria-hidden>←</span>}
        <span className="min-w-24 text-center font-display text-lg font-bold">{m.day === m.today ? "Today" : fmtDay(m.day)}</span>
        {next <= m.week.end ? <Link href={`${base}?day=${next}`} className="btn btn-sm" aria-label="Next day">→</Link> : <span className="btn btn-sm opacity-40" aria-hidden>→</span>}
        {m.home?.mine && !m.final && <Link href={`/leagues/${id}/teams/${m.home.id}?day=${m.day}`} className="btn btn-primary ml-auto">Set my lineup</Link>}
        {m.away?.mine && !m.final && <Link href={`/leagues/${id}/teams/${m.away.id}?day=${m.day}`} className="btn btn-primary ml-auto">Set my lineup</Link>}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {m.home && <Lineup side={m.home} />}
        {m.away && <Lineup side={m.away} />}
      </div>
    </div>
  );
}
