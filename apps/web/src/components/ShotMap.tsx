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
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-xl" role="img" aria-label="Shot map" onMouseLeave={() => setHover(null)}>
          <path d={`M0,0 H${W - 28 * S} A${28 * S},${28 * S} 0 0 1 ${W},${28 * S} V${H - 28 * S} A${28 * S},${28 * S} 0 0 1 ${W - 28 * S},${H} H0 Z`} fill="none" stroke="var(--grid)" strokeWidth={2} />
          <line x1={px(25)} x2={px(25)} y1={0} y2={H} stroke="#257de0" strokeOpacity={0.35} strokeWidth={3} />
          <line x1={px(89)} x2={px(89)} y1={py(42.5)} y2={py(-42.5)} stroke="#ec4647" strokeOpacity={0.35} strokeWidth={2} />
          <circle cx={px(69)} cy={py(22)} r={15 * S} fill="none" stroke="var(--grid)" />
          <circle cx={px(69)} cy={py(-22)} r={15 * S} fill="none" stroke="var(--grid)" />
          <rect x={px(89)} y={py(3)} width={3 * S} height={6 * S} fill="none" stroke="var(--text-secondary)" />
          {norm.map((s, i) => (
            <circle key={i} cx={px(s.x)} cy={py(s.y)} r={s.type === "goal" ? 7 : 5}
              fill={s.type === "goal" ? "var(--series-2)" : "var(--series-1)"} fillOpacity={s.type === "goal" ? 1 : 0.55}
              stroke="var(--surface-1)" strokeWidth={2}
              onMouseEnter={() => setHover(i)} />
          ))}
        </svg>
        {h && (
          <div className="pointer-events-none absolute rounded border border-[var(--grid)] bg-[var(--surface-1)] px-2 py-1 text-xs shadow"
            style={{ left: `${(px(h.x) / W) * 100}%`, top: `${(py(h.y) / H) * 100}%`, transform: "translate(-50%, -120%)" }}>
            <div className="font-medium">{h.type === "goal" ? "Goal" : h.type === "missed-shot" ? "Missed" : "Shot on goal"}</div>
            <div className="num">{h.shotDistance != null ? `${h.shotDistance} ft` : ""} {h.shotType ?? ""}</div>
          </div>
        )}
      </div>
    </div>
  );
}
