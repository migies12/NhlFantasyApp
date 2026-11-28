import { jerseyFor, type JerseySpec } from "@/lib/jerseys";
import { teamColor } from "@/lib/teamColors";

const BODY = "M70 8 Q100 20 130 8 L160 16 L198 58 L176 104 L156 92 L156 194 L44 194 L44 92 L24 104 L2 58 L40 16 Z";
// Cuff lines (outer edge of each sleeve) and the unit vector pointing up the sleeve, used to lay stripes parallel to the cuff.
const CUFFS = [
  { a: [2, 58], b: [24, 104], n: [0.9, -0.43] },
  { a: [198, 58], b: [176, 104], n: [-0.9, -0.43] },
] as const;

/** Stripe bands as [colour, offset from the edge, width], outer band first, with thin gaps of the body colour. */
function bands(stripes: string[], start: number, wide: number, thin: number) {
  const out: [string, number, number][] = [];
  let o = start;
  stripes.forEach((c, i) => {
    const w = i === 0 ? wide : thin;
    out.push([c, o, w]);
    o += w + 3;
  });
  return out;
}

/** The back of a home jersey: club colours, sleeve and hem stripes, surname arched over the number. No logos. */
export function JerseyBack({ spec, surname, number, id }: { spec: JerseySpec; surname: string; number?: number | null; id: string }) {
  const name = surname.toUpperCase();
  const nameSize = Math.min(19, 150 / Math.max(4, name.length * 0.62));
  const sleeve = bands(spec.stripes, 9, 9, 5);
  const hem = spec.hem === "block" ? [[spec.stripes[0]!, 150, 26] as [string, number, number]] : spec.hem === "bands" ? bands(spec.stripes, 152, 9, 5) : [];
  return (
    <svg viewBox="0 0 200 200" aria-hidden="true">
      <defs>
        <clipPath id={`${id}-clip`}><path d={BODY} /></clipPath>
        <path id={`${id}-arc`} d="M54 62 Q100 44 146 62" />
      </defs>
      <g clipPath={`url(#${id}-clip)`}>
        <path d={BODY} fill={spec.base} />
        {spec.yoke && <path d="M0 0 H200 V40 L156 52 H44 L0 40 Z" fill={spec.yoke} />}
        {CUFFS.map((c, i) =>
          sleeve.map(([col, off, w]) => {
            const d = off + w / 2;
            const [ax, ay] = [c.a[0] + c.n[0] * d, c.a[1] + c.n[1] * d];
            const [bx, by] = [c.b[0] + c.n[0] * d, c.b[1] + c.n[1] * d];
            const dx = (bx - ax) * 0.6, dy = (by - ay) * 0.6;
            return <line key={`${i}-${off}`} x1={ax - dx} y1={ay - dy} x2={bx + dx} y2={by + dy} stroke={col} strokeWidth={w} />;
          }),
        )}
        {hem.map(([col, y, h]) => <rect key={y} x="0" y={y} width="200" height={h} fill={col} />)}
      </g>
      <path d={BODY} fill="none" className="jersey-edge" strokeWidth="1.5" />
      <path d="M70 8 Q100 20 130 8" fill="none" stroke="#000" strokeOpacity="0.35" strokeWidth="3" />
      <text fontFamily="var(--font-display-face), sans-serif" fontWeight="900" fontSize={nameSize} fill={spec.name} textAnchor="middle" letterSpacing="1">
        <textPath href={`#${id}-arc`} startOffset="50%">{name}</textPath>
      </text>
      {number != null && (
        <text x="100" y="134" textAnchor="middle" fontFamily="var(--font-display-face), sans-serif" fontWeight="900" fontSize="66" fill={spec.number}
          stroke={spec.outline ?? "none"} strokeWidth={spec.outline ? 5 : 0} paintOrder="stroke" strokeLinejoin="round">
          {number}
        </text>
      )}
    </svg>
  );
}

/**
 * The card front on a player page: a 2.5:3.5 card with the player's jersey (back view, in his club's colours),
 * an ink position flag on the right edge, and a name band with a 4px team-colour rule.
 */
export function PlayerCard({ name, surname, number, team, flag, line }: { name: string; surname: string; number?: number | null; team?: string | null; flag: string; line: string }) {
  return (
    <div className="player-card" style={{ "--team": teamColor(team) } as React.CSSProperties}>
      <div className="in">
        <div className="art">
          <JerseyBack spec={jerseyFor(team)} surname={surname} number={number} id="card-jersey" />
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
