import type { MatchupView, StandingsView } from "@nhl/league";
import Link from "next/link";
import { TickNumber } from "@/components/LiveScores";

export type IceSide = { name: string; sub?: string | null; score: number | null; projected?: number | null; gamesLeft?: number | null };

const ordinal = (n: number) => `${n}${["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10 < 4 ? n % 10 : 0]}`;
const weekday = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 864e5);

/**
 * The matchup header as centre ice: your team on the left, the opponent on the right, faint blue lines and a
 * faint red centre line with a faceoff circle for the week and day, and one win-chance meter under it.
 */
export function CentreIce({ left, right, week, centreBig, centreSmall, winChance, href, label, foot }: {
  left: IceSide;
  right: IceSide;
  week: string;
  centreBig: string;
  centreSmall: string;
  /** Chance the left side wins, 0..1 */
  winChance?: number | null;
  href?: string;
  label?: string;
  foot?: React.ReactNode;
}) {
  const lead = (a: number | null, b: number | null) => (a ?? 0) >= (b ?? 0);
  const side = (s: IceSide, r: boolean, leading: boolean) => (
    <div className={`side${r ? " r" : ""}`}>
      <span className="team-name">{s.name}</span>
      {s.sub && <span className="mgr">{s.sub}</span>}
      <TickNumber value={s.score} className={`big${leading ? "" : " trail"}`} />
      {(s.projected != null || s.gamesLeft != null) && (
        <span className="proj" title="Points so far plus each player's points per game for every game left in an active slot">
          {[s.projected != null ? `Projected ${s.projected.toFixed(1)}` : null, s.gamesLeft != null ? `${s.gamesLeft} game${s.gamesLeft === 1 ? "" : "s"} left` : null].filter(Boolean).join(", ")}
        </span>
      )}
    </div>
  );
  const body = (
    <>
      {side(left, false, lead(left.score, right.score))}
      <span className="blue-line" />
      <div className="mid">
        <div className="faceoff"><span>{week}<b>{centreBig}</b>{centreSmall}</span></div>
      </div>
      <span className="blue-line rt" />
      {side(right, true, lead(right.score, left.score))}
    </>
  );
  return (
    <div>
      {href ? (
        <Link href={href} className="centre-ice" aria-label={label ?? "This week's matchup"}>{body}</Link>
      ) : (
        <section className="centre-ice" aria-label={label ?? "This week's matchup"}>{body}</section>
      )}
      {(winChance != null || foot) && (
        <div className="matchup-foot">
          {winChance != null && (
            <>
              <span title="Rough chance from the projection and how much single games vary">Win chance <b>{Math.round(winChance * 100)}%</b></span>
              <span className="meter" aria-hidden><i style={{ width: `${Math.round(winChance * 100)}%` }} /></span>
            </>
          )}
          {foot}
        </div>
      )}
    </div>
  );
}

/** Centre ice props from a matchup, seen from one team (it goes on the left). */
export function iceFromMatchup(m: MatchupView, perspectiveTeamId?: string | null, standings?: StandingsView | null) {
  const flip = !!perspectiveTeamId && m.away?.id === perspectiveTeamId;
  const rec = (teamId: string) => {
    const r = standings?.rows.find((x) => x.teamId === teamId);
    return r && r.wins + r.losses + r.ties > 0 ? `${r.wins}-${r.losses}-${r.ties}, ${ordinal(r.rank)}` : null;
  };
  const fromSide = (s: NonNullable<MatchupView["home"]>, projected: number | null): IceSide => ({
    name: s.name,
    sub: [s.manager?.name, rec(s.id)].filter(Boolean).join(", ") || null,
    score: s.total,
    projected,
    gamesLeft: m.final ? null : s.gamesLeft,
  });
  const p = m.projection;
  const home: IceSide = m.home ? fromSide(m.home, p ? p.projected[0] : null) : { name: "Bye", score: null };
  const away: IceSide = m.away
    ? fromSide(m.away, p ? p.projected[1] : null)
    : { name: m.vsMedian ? "League median" : "Bye week", sub: m.vsMedian ? "Beat it for a win" : null, score: m.vsMedian ? m.medianPoints ?? 0 : null, projected: p && m.vsMedian ? p.projected[1] : null };
  const inWeek = m.today >= m.week.start && m.today <= m.week.end;
  const daysLeft = inWeek ? daysBetween(m.today, m.week.end) : 0;
  const week = `${m.week.kind === "playoff" ? "Playoffs, w" : "W"}eek ${m.week.week}`;
  const [centreBig, centreSmall] = m.final
    ? ["Final", m.isTie ? "Tie" : "Week over"]
    : inWeek
      ? [weekday(m.today), daysLeft === 0 ? "Last day" : `${daysLeft} day${daysLeft === 1 ? "" : "s"} left`]
      : m.today < m.week.start
        ? [weekday(m.week.start), "Starts"]
        : ["Done", "Being scored"];
  const winHome = p && (m.away || m.vsMedian) ? p.winChance : null;
  return {
    left: flip ? away : home,
    right: flip ? home : away,
    week,
    centreBig,
    centreSmall,
    winChance: winHome == null ? null : flip ? 1 - winHome : winHome,
    live: !m.final && inWeek,
  };
}
