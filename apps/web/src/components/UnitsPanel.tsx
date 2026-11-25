import type { UnitLabel } from "@nhl/db";
import Link from "next/link";
import { toi } from "@/lib/format";
import { UNIT_HELP, UnitBadge } from "./Badges";

type Row = { playerId: number; firstName: string; lastName: string; position: string; label: UnitLabel; secondsPerGame: number; games: number };

export function UnitsPanel({ rows }: { rows: Row[] }) {
  const games = rows[0]?.games ?? 0;
  return (
    <div className="rounded-lg border border-[var(--grid)] p-4">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-semibold">Special-teams units</h2>
        <p className="text-xs text-[var(--text-secondary)]" title={UNIT_HELP}>From shifts in the last {games} games · time is per game</p>
      </div>
      {rows.length === 0 ? (
        <p className="text-sm text-[var(--text-secondary)]">No recent games with shift data yet.</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {(["PP1", "PP2", "PK1", "PK2"] as const).map((u) => (
            <div key={u}>
              <div className="mb-1"><UnitBadge label={u} /></div>
              <ul className="num text-sm">
                {rows.filter((r) => r.label === u).map((r) => (
                  <li key={r.playerId} className="flex justify-between border-b border-[var(--grid)]/50 py-1">
                    <span><Link href={`/players/${r.playerId}`} className="hover:underline">{r.firstName} {r.lastName}</Link> <span className="text-xs text-[var(--text-secondary)]">{r.position}</span></span>
                    <span className="text-[var(--text-secondary)]">{toi(r.secondsPerGame)}</span>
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
