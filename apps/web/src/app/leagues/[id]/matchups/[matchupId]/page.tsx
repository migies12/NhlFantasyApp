import { addDaysIso, getMatchup, isLeagueError, type MatchupView } from "@nhl/league";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AutoRefresh } from "@/components/AutoRefresh";
import { Avatar, TeamLogo } from "@/components/Avatar";
import { PlayerHeadshot } from "@/components/Badges";
import { btnCls, cardCls } from "@/components/ui";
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
        <thead><tr><th>Slot</th><th>Player</th><th>Game</th><th className="r">Day</th><th className="r">Week</th></tr></thead>
        <tbody>
          {players.map((p) => (
            <tr key={p.playerId} className={p.active ? "" : "opacity-60"}>
              <td className="font-display text-[13px] font-semibold">{p.slot === "BN" ? "Bench" : p.slot}</td>
              <td>
                <Link href={`/players/${p.playerId}`} className="flex items-center gap-2 hover:underline">
                  <PlayerHeadshot src={p.headshotUrl} name={p.name} size={30} />
                  <span className="whitespace-nowrap font-semibold">{p.name}</span>
                </Link>
              </td>
              <td className="whitespace-nowrap text-sm text-[var(--text-secondary)]">
                {p.game ? `${p.game.home ? "vs" : "@"} ${p.game.opponent} · ${p.game.started ? (p.game.score ? (["OFF", "FINAL"].includes(p.game.state) ? `Final ${p.game.score}` : `Live ${p.game.score}`) : "Started") : p.game.start ? time(p.game.start) : ""}` : "No game"}
              </td>
              <td className="r font-semibold">{p.dayPoints == null ? "–" : p.dayPoints.toFixed(1)}</td>
              <td className="r">{p.weekPoints.toFixed(1)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Header({ side, winner }: { side: Side; winner: boolean }) {
  return (
    <div className={`flex items-center gap-3 ${side.mine ? "" : ""}`}>
      <TeamLogo name={side.name} abbrev={side.abbrev} src={side.logoUrl} accent={side.manager?.accentColor} size={52} />
      <div className="min-w-0">
        <div className="truncate font-display text-xl font-bold">{side.name}{winner && <span className="ml-2 text-sm text-[var(--series-1)]">Winner</span>}</div>
        {side.manager && (
          <div className="flex items-center gap-1.5 text-sm text-[var(--text-secondary)]">
            <Avatar name={side.manager.name} src={side.manager.imageUrl} accent={side.manager.accentColor} size={18} />
            {side.manager.name}
          </div>
        )}
        <div className="text-xs text-[var(--text-secondary)]">{side.gamesLeft} game{side.gamesLeft === 1 ? "" : "s"} left this week</div>
      </div>
    </div>
  );
}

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
  return (
    <div className="space-y-5">
      {!m.final && <AutoRefresh seconds={60} />}
      <div>
        <Link href={`/leagues/${id}/scoreboard?week=${m.week.week}`} className="text-sm text-[var(--text-secondary)] hover:underline">← Week {m.week.week} scoreboard</Link>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          {m.week.kind === "playoff" ? "Playoffs · " : ""}Week {m.week.week} · {fmtDay(m.week.start)} – {fmtDay(m.week.end)} · {m.final ? "Final" : m.today < m.week.start ? "Not started" : "Live, updates every minute"}
        </p>
      </div>
      <section className={`${cardCls} grid items-center gap-4 md:grid-cols-[1fr_auto_1fr]`}>
        {m.home && <Header side={m.home} winner={m.final && m.winnerTeamId === m.home.id} />}
        <div className="text-center font-display text-4xl font-extrabold tabular-nums">
          {(m.home?.total ?? 0).toFixed(1)} <span className="text-2xl text-[var(--text-secondary)]">–</span> {m.away ? m.away.total.toFixed(1) : m.vsMedian ? (m.medianPoints ?? 0).toFixed(1) : "Bye"}
          {m.final && m.isTie && <div className="text-sm font-semibold text-[var(--text-secondary)]">Tie</div>}
        </div>
        {m.away ? <div className="md:justify-self-end"><Header side={m.away} winner={m.final && m.winnerTeamId === m.away.id} /></div> : <div className="text-center text-[var(--text-secondary)] md:justify-self-end">{m.vsMedian ? "League median" : "Bye week"}</div>}
      </section>
      <div className="flex items-center gap-2">
        {prev >= m.week.start && <Link href={`${base}?day=${prev}`} className={btnCls}>←</Link>}
        <span className="font-display text-lg font-semibold">{m.day === m.today ? "Today" : fmtDay(m.day)}</span>
        {next <= m.week.end && <Link href={`${base}?day=${next}`} className={btnCls}>→</Link>}
        {m.home?.mine && !m.final && <Link href={`/leagues/${id}/teams/${m.home.id}?day=${m.day}`} className="ml-auto text-sm underline">Set my lineup</Link>}
        {m.away?.mine && !m.final && <Link href={`/leagues/${id}/teams/${m.away.id}?day=${m.day}`} className="ml-auto text-sm underline">Set my lineup</Link>}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {m.home && <Lineup side={m.home} />}
        {m.away && <Lineup side={m.away} />}
      </div>
    </div>
  );
}
