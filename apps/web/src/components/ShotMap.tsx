"use client";
import { useState } from "react";

export interface Shot { x: number; y: number; type: string; shotDistance: number | null; shotType: string | null }

/**
 * Offensive half of the rink (x 0..100 ft, y -42.5..42.5), all shots flipped to attack the right net.
 * Goals use series-2 and a larger marker so identity never relies on color alone.
 */
export function ShotMap({ shots }: { shots: Shot[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const S = 6; // px per foot
  const W = 100 * S, H = 85 * S;
  const px = (x: number) => x * S;
  const py = (y: number) => (42.5 - y) * S;
  const norm = shots.map((s) => (s.x < 0 ? { ...s, x: -s.x, y: -s.y } : s));
  const goals = norm.filter((s) => s.type === "goal").length;
  const h = hover != null ? norm[hover] : null;

  return (
    <div>
      <div className="mb-2 flex gap-4 text-xs text-[var(--text-secondary)]">
        <span className="flex items-center gap-1"><svg width="10" height="10"><circle cx="5" cy="5" r="4" fill="var(--series-1)" /></svg> Shot or miss ({norm.length - goals})</span>
        <span className="flex items-center gap-1"><svg width="12" height="12"><circle cx="6" cy="6" r="5.5" fill="var(--series-2)" /></svg> Goal ({goals})</span>
      </div>
      {/* The tooltip is positioned in % of this wrapper, so it must be exactly the SVG's size. */}
      <div className="relative w-full max-w-xl">
        <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" role="img" aria-label="Shot map" onMouseLeave={() => setHover(null)}>
          {/* Offensive half of the rink: centre red line at x=0, blue line at 25 ft, goal line at 89 ft. */}
          <path d={`M0,0 H${W - 28 * S} A${28 * S},${28 * S} 0 0 1 ${W},${28 * S} V${H - 28 * S} A${28 * S},${28 * S} 0 0 1 ${W - 28 * S},${H} H0 Z`} fill="var(--ice)" stroke="var(--ice-line)" strokeWidth={3} />
          <rect x={0} y={0} width={S} height={H} fill="var(--rink-red)" fillOpacity={0.55} />
          <rect x={px(25) - S / 2} y={0} width={S} height={H} fill="var(--rink-blue)" fillOpacity={0.6} />
          <line x1={px(89)} x2={px(89)} y1={py(42.5) + 4 * S} y2={py(-42.5) - 4 * S} stroke="var(--rink-red)" strokeOpacity={0.7} strokeWidth={2} />
          <circle cx={px(69)} cy={py(22)} r={15 * S} fill="none" stroke="var(--rink-red)" strokeOpacity={0.45} strokeWidth={2} />
          <circle cx={px(69)} cy={py(-22)} r={15 * S} fill="none" stroke="var(--rink-red)" strokeOpacity={0.45} strokeWidth={2} />
          <circle cx={px(69)} cy={py(22)} r={4} fill="var(--rink-red)" fillOpacity={0.6} />
          <circle cx={px(69)} cy={py(-22)} r={4} fill="var(--rink-red)" fillOpacity={0.6} />
          <circle cx={px(20)} cy={py(22)} r={4} fill="var(--rink-red)" fillOpacity={0.6} />
          <circle cx={px(20)} cy={py(-22)} r={4} fill="var(--rink-red)" fillOpacity={0.6} />
          <path d={`M${px(89)},${py(4)} A${6 * S},${6 * S} 0 0 0 ${px(89)},${py(-4)} Z`} fill="var(--rink-blue)" fillOpacity={0.18} stroke="var(--rink-red)" strokeOpacity={0.6} />
          <rect x={px(89)} y={py(3)} width={3 * S} height={6 * S} fill="none" stroke="var(--text-secondary)" strokeWidth={2} />
          {norm.map((s, i) => (
            <circle key={i} cx={px(s.x)} cy={py(s.y)} r={s.type === "goal" ? 7 : 5}
              fill={s.type === "goal" ? "var(--series-2)" : "var(--series-1)"} fillOpacity={s.type === "goal" ? 1 : 0.55}
              stroke={hover === i ? "var(--text-primary)" : "var(--ice)"} strokeWidth={2}
              onMouseEnter={() => setHover(i)} />
          ))}
        </svg>
        {h && (
          <div className="pointer-events-none absolute z-10 whitespace-nowrap rounded-lg border border-[var(--grid)] bg-[var(--surface-1)] px-2 py-1 text-xs shadow-md"
            style={{ left: `${(px(h.x) / W) * 100}%`, top: `${(py(h.y) / H) * 100}%`, transform: "translate(-50%, -120%)" }}>
            <div className="font-medium">{h.type === "goal" ? "Goal" : h.type === "missed-shot" ? "Missed" : "Shot on goal"}</div>
            <div className="num">{h.shotDistance != null ? `${h.shotDistance} ft` : ""} {h.shotType ?? ""}</div>
          </div>
        )}
      </div>
    </div>
  );
}
