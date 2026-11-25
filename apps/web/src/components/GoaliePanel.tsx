import type { TeamGoalies } from "@nhl/db";
import Link from "next/link";
import { StarterBadge } from "./Badges";

export function GoaliePanel({ data }: { data: TeamGoalies }) {
  const { nextGame, goalies, confirmed } = data;
  return (
    <div className="rounded-lg border border-[var(--grid)] p-4">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-semibold">Goalies</h2>
        {nextGame && (
          <p className="text-xs text-[var(--text-secondary)]">
            Next game: {nextGame.date} {nextGame.home ? "vs" : "@"} {nextGame.opponent} · {confirmed ? "starter confirmed by NHL" : "starter projected"}
          </p>
        )}
      </div>
      <table className="num w-full text-sm">
        <thead>
          <tr className="text-left text-xs uppercase tracking-wide text-[var(--text-secondary)]">
            <th className="pb-1 font-medium">Goalie</th>
            <th className="pb-1 font-medium">Next game</th>
            <th className="pb-1 text-right font-medium" title="Regular-season starts">GS</th>
            <th className="pb-1 text-right font-medium" title="Starts in the team's last 5 games">Last 5</th>
            <th className="pb-1 text-right font-medium">Last start</th>
          </tr>
        </thead>
        <tbody>
          {goalies.map((g) => (
            <tr key={g.playerId} className="border-t border-[var(--grid)]/60">
              <td className="py-1.5"><Link href={`/players/${g.playerId}`} className="font-medium hover:underline">{g.name}</Link>{g.startedLastGame && <span className="ml-2 text-xs text-[var(--text-secondary)]">started last game</span>}</td>
              <td>{nextGame ? <StarterBadge status={g.status} /> : "–"}</td>
              <td className="text-right">{g.starts}</td>
              <td className="text-right">{g.startsLast5}</td>
              <td className="text-right">{g.lastStart ?? "–"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
