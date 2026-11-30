"use client";
import { goalieStatLine, skaterStatLine } from "@nhl/league/rules";
import { fantasyPoints } from "@nhl/stats";
import { fmt, toi } from "@/lib/format";
import { useScoringRules } from "@/lib/scoring";
import { PointsButton } from "./PointsBreakdown";

/** One season line (career table) or one game (game log), skater or goalie numbers. */
export interface StatLineRow {
  key: string;
  /** First cell: season label or game date. */
  label: string;
  /** Second cell: team(s), or opponent like "vs BOS". */
  sub: string;
  /** Game result like "W 4-2" (game log only). */
  result?: string | null;
  /** Current season from our own game data (shown with a "live" note). */
  ours?: boolean;
  total?: boolean;
  gp: number;
  goals: number;
  assists: number;
  points: number;
  plusMinus: number;
  pim: number;
  ppg: number;
  ppa: number;
  shg: number;
  sha: number;
  gwg: number;
  sog: number;
  hits: number;
  blocks: number;
  takeaways: number;
  giveaways: number;
  fow: number;
  fol: number;
  toiSeconds: number;
  gs?: number | null;
  wins?: number | null;
  losses?: number | null;
  otl?: number | null;
  shotsAgainst?: number | null;
  saves?: number | null;
  goalsAgainst?: number | null;
  shutouts?: number | null;
  decision?: string | null;
}

const T = ({ t, c }: { t: string; c: string }) => <th className="r" title={t}>{c}</th>;
const svPct = (r: StatLineRow) => (r.shotsAgainst ? (r.saves ?? 0) / r.shotsAgainst : null);
const fmtSv = (v: number | null) => (v == null ? "–" : v.toFixed(3).replace(/^0/, ""));
const DECISION: Record<string, string> = { W: "W", L: "L", O: "OTL" };

/**
 * Season-by-season or game-by-game numbers with fantasy points under the visitor's scoring.
 * `kind` picks the first column's header; `goalie` switches to goalie columns.
 */
export function StatLinesTable({ rows, goalie, kind, playerName }: { rows: StatLineRow[]; goalie: boolean; kind: "season" | "game"; playerName?: string }) {
  const [rules] = useScoringRules();
  const lineOf = (r: StatLineRow) =>
    goalie
      ? goalieStatLine({ wins: r.wins ?? 0, losses: r.losses ?? 0, otl: r.otl ?? 0, saves: r.saves ?? 0, goalsAgainst: r.goalsAgainst ?? 0, shutouts: r.shutouts ?? 0 })
      : skaterStatLine({ ...r, cf5v5: 0 });
  const fpts = (r: StatLineRow) => fantasyPoints(lineOf(r), rules);
  const perGame = kind === "season";
  const game = kind === "game";
  return (
    <div className="table-wrap">
      <table className="stat-table">
        <thead>
          <tr>
            <th className="sticky-col">{game ? "Date" : "Season"}</th>
            <th>{game ? "Opp" : "Team"}</th>
            {game && <th>Result</th>}
            {!game && <T t="Games played" c="GP" />}
            {goalie ? (
              <>
                {!game && <T t="Games started" c="GS" />}
                {game ? <th title="Decision">Dec</th> : <><T t="Wins" c="W" /><T t="Regulation losses" c="L" /><T t="Overtime and shootout losses" c="OTL" /></>}
                <T t="Shots against" c="SA" /><T t="Saves" c="SV" /><T t="Goals against" c="GA" /><T t="Save percentage" c="SV%" />
                <T t="Goals against per 60 minutes" c="GAA" />
                {!game && <T t="Shutouts" c="SO" />}
                <T t={perGame ? "Average time on ice" : "Time on ice"} c={perGame ? "TOI/GP" : "TOI"} />
              </>
            ) : (
              <>
                <T t="Goals" c="G" /><T t="Assists" c="A" /><T t="Points" c="P" /><T t="Plus/minus" c="+/-" />
                <T t="Power-play points" c="PPP" /><T t="Short-handed points" c="SHP" />
                {!game && <T t="Game-winning goals" c="GWG" />}
                <T t="Shots on goal" c="SOG" />
                {!game && <T t="Shooting percentage" c="Sh%" />}
                <T t="Hits" c="HIT" /><T t="Blocked shots" c="BLK" /><T t="Penalty minutes" c="PIM" /><T t="Faceoffs won" c="FOW" />
                <T t={perGame ? "Average time on ice" : "Time on ice"} c={perGame ? "TOI/GP" : "TOI"} />
              </>
            )}
            <T t="Fantasy points with your scoring rules (edit on the Fantasy scoring page)" c="FPTS" />
            {perGame && <T t="Fantasy points per game" c="FPTS/GP" />}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const f = fpts(r);
            const avgToi = perGame ? (r.gp ? r.toiSeconds / r.gp : null) : r.toiSeconds;
            return (
              <tr key={r.key} className={r.total ? "font-semibold" : r.ours ? "now" : undefined}>
                <td className="sticky-col whitespace-nowrap">
                  {r.label}
                  {r.ours && <span className="badge badge-soft ml-2" title="Kept up to date from every game we've processed">Live</span>}
                </td>
                <td className="whitespace-nowrap">{r.sub || "–"}</td>
                {game && <td className={`whitespace-nowrap ${r.result?.startsWith("W") ? "text-win" : ""}`}>{r.result ?? "–"}</td>}
                {!game && <td className="r">{r.gp}</td>}
                {goalie ? (
                  <>
                    {!game && <td className="r">{r.gs ?? "–"}</td>}
                    {game ? <td>{r.decision ? DECISION[r.decision] ?? r.decision : "–"}</td> : <><td className="r">{r.wins ?? 0}</td><td className="r">{r.losses ?? 0}</td><td className="r">{r.otl ?? 0}</td></>}
                    <td className="r">{r.shotsAgainst ?? 0}</td><td className="r">{r.saves ?? 0}</td><td className="r">{r.goalsAgainst ?? 0}</td>
                    <td className="r">{fmtSv(svPct(r))}</td>
                    <td className="r">{fmt(r.toiSeconds ? ((r.goalsAgainst ?? 0) * 3600) / r.toiSeconds : null, 2)}</td>
                    {!game && <td className="r">{r.shutouts ?? 0}</td>}
                    <td className="r">{avgToi == null ? "–" : toi(avgToi)}</td>
                  </>
                ) : (
                  <>
                    <td className="r">{r.goals}</td><td className="r">{r.assists}</td><td className="r">{r.points}</td><td className="r">{r.plusMinus}</td>
                    <td className="r">{r.ppg + r.ppa}</td><td className="r">{r.shg + r.sha}</td>
                    {!game && <td className="r">{r.gwg}</td>}
                    <td className="r">{r.sog}</td>
                    {!game && <td className="r">{r.sog ? ((100 * r.goals) / r.sog).toFixed(1) : "–"}</td>}
                    <td className="r">{r.hits}</td><td className="r">{r.blocks}</td><td className="r">{r.pim}</td><td className="r">{r.fow}</td>
                    <td className="r">{avgToi == null ? "–" : toi(avgToi)}</td>
                  </>
                )}
                <td className={`r font-display text-[17px] font-extrabold ${f === 0 ? "zero" : ""}`}>
                  {game && !r.total ? (
                    <PointsButton value={f} name={playerName ?? "This game"} context={[r.label, r.sub, r.result].filter(Boolean).join(", ")} source={{ kind: "line", line: lineOf(r), rules }} rulesNote="Your scoring rules (change them on the Fantasy scoring page)." />
                  ) : (
                    f.toFixed(1)
                  )}
                </td>
                {perGame && <td className="r">{r.gp ? (f / r.gp).toFixed(2) : "–"}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
