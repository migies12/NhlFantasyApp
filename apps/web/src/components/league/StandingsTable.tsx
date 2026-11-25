import type { StandingsView } from "@nhl/league";
import Link from "next/link";
import { TeamLogo } from "../Avatar";

/** Standings with a line under the last playoff spot. */
export function StandingsTable({ leagueId, data }: { leagueId: string; data: StandingsView }) {
  return (
    <div className="table-wrap">
      <table className="stat-table">
        <thead>
          <tr>
            <th className="r">#</th><th>Team</th><th className="r">W</th><th className="r">L</th><th className="r">T</th>
            <th className="r" title="Win percentage; a tie counts as half a win">Pct</th><th className="r" title="Games back of first">GB</th>
            <th className="r" title="Points for">PF</th><th className="r" title="Points against">PA</th><th className="r">Strk</th>
          </tr>
        </thead>
        <tbody>
          {data.rows.map((r) => (
            <tr key={r.teamId} className={`${r.mine ? "mine" : ""} ${r.rank === data.playoffTeams ? "[&>td]:border-b-2 [&>td]:border-b-[var(--action)]" : ""}`}>
              <td className={`r font-display text-base font-bold ${r.rank === 1 ? "text-[var(--gold)]" : "text-[var(--text-muted)]"}`}>{r.rank}</td>
              <td>
                <Link href={`/leagues/${leagueId}/teams/${r.teamId}`} className="flex items-center gap-2.5 hover:underline">
                  <TeamLogo name={r.name} abbrev={r.abbrev} src={r.logoUrl} accent={r.accentColor} size={30} />
                  <span>
                    <span className={`block ${r.mine ? "font-bold" : "font-semibold"}`}>{r.name}</span>
                    {r.manager && <span className="text-xs text-[var(--text-secondary)]">{r.manager}</span>}
                  </span>
                </Link>
              </td>
              <td className="r font-semibold">{r.wins}</td><td className="r">{r.losses}</td><td className="r">{r.ties}</td>
              <td className="r">{r.pct.toFixed(3).replace(/^0/, "")}</td>
              <td className="r">{r.gamesBack === 0 ? "–" : r.gamesBack.toFixed(1)}</td>
              <td className="r">{r.pointsFor.toFixed(1)}</td><td className="r">{r.pointsAgainst.toFixed(1)}</td>
              <td className={`r font-bold ${r.streak?.startsWith("W") ? "text-win" : r.streak?.startsWith("L") ? "text-loss" : ""}`}>{r.streak || "–"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {data.playoffTeams > 0 && <p className="px-4 py-2 text-xs text-[var(--text-secondary)]">The top {data.playoffTeams} make the playoffs (line under the last spot). Ties: points for, then head-to-head, then points against.</p>}
    </div>
  );
}
