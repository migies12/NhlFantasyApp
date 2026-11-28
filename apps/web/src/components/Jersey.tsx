import { teamColor } from "@/lib/teamColors";

/** The jersey chip: number on a quiet square with a 3px team-colour bar. The identity mark for a player in a list. */
export function Jersey({ number, team, small = false }: { number?: number | null; team?: string | null; small?: boolean }) {
  return (
    <span aria-hidden className={`jersey${small ? " jersey-sm" : ""}`} style={{ "--team": teamColor(team) } as React.CSSProperties}>
      {number ?? ""}
    </span>
  );
}
