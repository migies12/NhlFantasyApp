import { addDaysIso, getMatchup, isLeagueError, type MatchupView } from "@nhl/league";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AutoRefresh } from "@/components/AutoRefresh";
import { Jersey } from "@/components/Jersey";
import { CentreIce, iceFromMatchup } from "@/components/league/CentreIce";
import { gameText, isLive } from "@/lib/games";
import { requireDb } from "@/lib/leagues";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

const fmtDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
type Side = NonNullable<MatchupView["home"]>;
const ORDER = ["C", "LW", "RW", "D", "UTIL", "G", "BN", "IR"];

function Lineup({ side }: { side: Side }) {
  const players = [...side.players].sort((a, b) => ORDER.indexOf(a.slot) - ORDER.indexOf(b.slot));
  return (
    <section className="min-w-0">
      <h2 className="sub-title mb-2">{side.name}</h2>
      <div className="table-wrap">
        <table className="stat-table">
          <thead><tr><th>Slot</th><th>Player</th><th className="r" title="Fantasy points that day">Day</th><th className="r" title="Fantasy points this week in an active slot">Week</th><th className="r" title="Points expected from games left this week in an active slot (points per game × games left)">Proj</th></tr></thead>
          <tbody>
            {players.map((p) => (
              <tr key={p.playerId} className={p.active ? "" : "[&>td]:text-[var(--ink-3)]"}>
                <td className="slot-letter !text-xl">{p.slot}</td>
                <td>
                  <Link href={`/players/${p.playerId}`} className="player-cell">
                    <Jersey number={p.sweaterNumber} team={p.nhlTeam} small />
                    <span className="min-w-0">
                      <span className="player-name-sm">{p.name}</span>
                      <span className={`player-meta game !text-[13px] ${p.game ? (isLive(p.game) ? "live" : "") : "none"}`}>{gameText(p.game)}</span>
                    </span>
                  </Link>
                </td>
                <td className={`r pts !text-lg ${!p.dayPoints ? "zero" : ""}`}>{p.dayPoints == null ? "–" : p.dayPoints.toFixed(1)}</td>
                <td className="r">{p.weekPoints.toFixed(1)}</td>
                <td className="r text-[var(--ink-2)]" title={p.gamesLeft ? `${p.gamesLeft} game${p.gamesLeft === 1 ? "" : "s"} left × ${p.fptsPerGame.toFixed(2)} per game` : undefined}>
                  {p.gamesLeft ? `+${p.projectedLeft.toFixed(1)}` : "–"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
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
  const homeLeads = homePts > awayPts;
  const mineId = m.home?.mine ? m.home.id : m.away?.mine ? m.away.id : null;
  const ice = iceFromMatchup(m, mineId);
  return (
    <div className="space-y-5">
      {!m.final && <AutoRefresh seconds={60} />}
      <Link href={`/leagues/${id}/scoreboard?week=${m.week.week}`} className="crumb">← Week {m.week.week} scoreboard</Link>
      <CentreIce {...ice} label={`${ice.week} matchup`} foot={<span>{fmtDay(m.week.start)} – {fmtDay(m.week.end)}{live ? <>, <span className="live-pill !text-sm !font-normal"><span className="live-dot" />updates every minute</span></> : ""}</span>} />
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="chip"><div className="stat-label">{m.home?.name ?? "Home"} {m.day === m.today ? "today" : fmtDay(m.day)}</div><div className="chip-value">{dayTotal(m.home).toFixed(1)}</div></div>
        <div className="chip"><div className="stat-label">{m.away?.name ?? "Opponent"} {m.day === m.today ? "today" : fmtDay(m.day)}</div><div className="chip-value">{m.away ? dayTotal(m.away).toFixed(1) : "–"}</div></div>
        <div className="chip"><div className="stat-label">Games left</div><div className="chip-value">{m.home?.gamesLeft ?? 0} <span className="text-sm font-semibold text-[var(--ink-2)]">vs {m.away?.gamesLeft ?? "–"}</span></div></div>
        <div className="chip"><div className="stat-label">{m.final ? "Margin" : "Lead"}</div><div className="chip-value truncate">{homePts === awayPts ? "Even" : `+${Math.abs(homePts - awayPts).toFixed(1)} ${(homeLeads ? m.home?.abbrev ?? m.home?.name : m.away?.abbrev ?? m.away?.name ?? "Median") ?? ""}`}</div></div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="stepper">
          {prev >= m.week.start ? <Link href={`${base}?day=${prev}`} aria-label="Previous day" scroll={false}>‹</Link> : <span aria-hidden>‹</span>}
          <span className="stepper-label">{m.day === m.today ? "Today" : fmtDay(m.day)}</span>
          {next <= m.week.end ? <Link href={`${base}?day=${next}`} aria-label="Next day" scroll={false}>›</Link> : <span aria-hidden>›</span>}
        </div>
        {m.home?.mine && !m.final && <Link href={`/leagues/${id}/teams/${m.home.id}?day=${m.day}`} className="btn btn-primary ml-auto">Set my lineup</Link>}
        {m.away?.mine && !m.final && <Link href={`/leagues/${id}/teams/${m.away.id}?day=${m.day}`} className="btn btn-primary ml-auto">Set my lineup</Link>}
      </div>
      <div className="grid gap-8 lg:grid-cols-2">
        {m.home && <Lineup side={m.home} />}
        {m.away && <Lineup side={m.away} />}
      </div>
    </div>
  );
}
