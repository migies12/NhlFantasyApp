import type { UnitLabel } from "@nhl/db";
import Link from "next/link";
import { toi } from "@/lib/format";
import { UNIT_HELP, UnitBadge } from "./Badges";
import { InjuryTag } from "@/components/Injury";
import { NewsButton } from "@/components/PlayerNews";

type Row = { playerId: number; firstName: string; lastName: string; position: string; label: UnitLabel; secondsPerGame: number; games: number };

export function UnitsPanel({ rows }: { rows: Row[] }) {
  const games = rows[0]?.games ?? 0;
  return (
    <div className="panel panel-blue">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="section-title">Special-teams units</h2>
        <p className="text-xs text-[var(--ink-2)]" title={UNIT_HELP}>From shifts in the last {games} games · time is per game</p>
      </div>
      {rows.length === 0 ? (
        <p className="text-sm text-[var(--ink-2)]">No recent games with shift data yet.</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {(["PP1", "PP2", "PK1", "PK2"] as const).map((u) => (
            <div key={u}>
              <div className="mb-1"><UnitBadge label={u} /></div>
              <ul className="num text-sm">
                {rows.filter((r) => r.label === u).map((r) => (
                  <li key={r.playerId} className="flex justify-between border-b border-[var(--line)] py-1.5 last:border-0">
                    <span><Link href={`/players/${r.playerId}`} className="font-medium hover:underline">{r.firstName} {r.lastName}</Link><InjuryTag playerId={r.playerId} /><NewsButton playerId={r.playerId} name={`${r.firstName} ${r.lastName}`} /> <span className="text-xs text-[var(--ink-2)]">{r.position}</span></span>
                    <span className="text-[var(--ink-2)]">{toi(r.secondsPerGame)}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
