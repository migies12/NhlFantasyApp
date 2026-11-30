import type { TeamGoalies } from "@nhl/db";
import Link from "next/link";
import { StarterBadge } from "./Badges";
import { InjuryTag } from "@/components/Injury";
import { NewsButton } from "@/components/PlayerNews";

export function GoaliePanel({ data }: { data: TeamGoalies }) {
  const { nextGame, goalies, confirmed } = data;
  return (
    <div className="panel panel-red">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="section-title">Goalies</h2>
        {nextGame && (
          <p className="text-xs text-[var(--ink-2)]">
            Next game {nextGame.date} {nextGame.home ? "vs" : "at"} {nextGame.opponent}, starter {confirmed ? "confirmed by the NHL" : "projected"}
          </p>
        )}
      </div>
      <table className="num w-full text-sm">
        <thead>
          <tr className="text-left text-[13px] text-[var(--ink-2)]">
            <th className="pb-1 font-medium">Goalie</th>
            <th className="pb-1 font-medium">Next game</th>
            <th className="pb-1 text-right font-medium" title="Regular-season starts">GS</th>
            <th className="pb-1 text-right font-medium" title="Starts in the team's last 5 games">Last 5</th>
            <th className="pb-1 text-right font-medium">Last start</th>
          </tr>
        </thead>
        <tbody>
          {goalies.map((g) => (
            <tr key={g.playerId} className="border-t border-[var(--line)]">
              <td className="py-1.5"><Link href={`/players/${g.playerId}`} className="font-medium hover:underline">{g.name}</Link><InjuryTag playerId={g.playerId} /><NewsButton playerId={g.playerId} name={g.name} />{g.startedLastGame && <span className="block text-xs text-[var(--ink-2)]">Started last game</span>}</td>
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
