import { teamColor } from "@/lib/teamColors";

/** Relative luminance of a #rrggbb colour (0 dark … 1 light), to keep the number readable on the jersey. */
function luminance(hex: string) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return 0;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(m[1]!.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

/**
 * The card front on a player page: a 2.5:3.5 card with jersey art in team colours and the number, an ink
 * position flag on the right edge, and a name band with a 4px team-colour rule. Team colour is identity here.
 */
export function PlayerCard({ name, number, team, flag, line }: { name: string; number?: number | null; team?: string | null; flag: string; line: string }) {
  const c = teamColor(team);
  const light = luminance(c) > 0.45;
  // Jersey art keeps its own fixed colours (it is a picture of a jersey, not UI).
  const numFill = light ? "#0e2148" : "#ffffff";
  return (
    <div className="player-card" style={{ "--team": c } as React.CSSProperties}>
      <div className="in">
        <div className="art">
          <svg viewBox="0 0 200 190" aria-hidden="true">
            <path d="M60 10 L80 4 Q100 22 120 4 L140 10 L196 46 L178 92 L152 80 L152 186 L48 186 L48 80 L22 92 L4 46 Z" fill={c} />
            <path d="M48 128 H152 V146 H48 Z" fill={light ? "#0e2148" : "#ffffff"} opacity={0.9} />
            <path d="M22 92 L4 46 L14 40 L32 86 Z M178 92 L196 46 L186 40 L168 86 Z" fill={light ? "#0e2148" : "#ffffff"} opacity={0.85} />
            {number != null && (
              <text x="100" y="112" textAnchor="middle" fontFamily="var(--font-display-face), sans-serif" fontWeight="900" fontSize="64" fill={numFill}>{number}</text>
            )}
          </svg>
        </div>
        <span className="flag">{flag}</span>
        <div className="name-band">
          <b>{name}</b>
          <span>{line}</span>
        </div>
      </div>
    </div>
  );
}
