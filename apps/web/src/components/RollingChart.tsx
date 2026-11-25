"use client";
import { useState } from "react";

export interface RollingPoint { date: string; value: number; label: string }

/** Single-series line: rolling average over the season. Crosshair + tooltip on hover. */
export function RollingChart({ points, yLabel }: { points: RollingPoint[]; yLabel: string }) {
  const [hover, setHover] = useState<number | null>(null);
  if (points.length < 2) return <p className="text-sm text-[var(--text-secondary)]">Not enough games yet.</p>;
  const W = 640, H = 200, L = 40, R = 12, T = 12, B = 28;
  const max = Math.max(...points.map((p) => p.value), 0.5);
  const yMax = Math.ceil(max * 2) / 2;
  const x = (i: number) => L + (i / (points.length - 1)) * (W - L - R);
  const y = (v: number) => T + (1 - v / yMax) * (H - T - B);
  const ticks = Array.from({ length: Math.round(yMax / 0.5) + 1 }, (_, i) => i * 0.5);
  const path = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join("");
  const h = hover != null ? points[hover] : null;

  return (
    <div className="relative max-w-3xl">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={yLabel}
        onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const px = ((e.clientX - rect.left) / rect.width) * W;
          const i = Math.round(((px - L) / (W - L - R)) * (points.length - 1));
          setHover(Math.max(0, Math.min(points.length - 1, i)));
        }}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="var(--grid)" strokeWidth={1} />
            <text x={L - 6} y={y(t)} textAnchor="end" dominantBaseline="middle" fontSize={11} fill="var(--text-secondary)">{t.toFixed(1)}</text>
          </g>
        ))}
        <text x={L} y={H - 8} fontSize={11} fill="var(--text-secondary)">{points[0]!.date}</text>
        <text x={W - R} y={H - 8} textAnchor="end" fontSize={11} fill="var(--text-secondary)">{points.at(-1)!.date}</text>
        <path d={path} fill="none" stroke="var(--series-1)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {h && hover != null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={T} y2={H - B} stroke="var(--text-secondary)" strokeDasharray="3 3" />
            <circle cx={x(hover)} cy={y(h.value)} r={5} fill="var(--series-1)" stroke="var(--surface-1)" strokeWidth={2} />
          </g>
        )}
      </svg>
      {h && hover != null && (
        <div className="pointer-events-none absolute top-0 rounded border border-[var(--grid)] bg-[var(--surface-1)] px-2 py-1 text-xs shadow"
          style={{ left: `${(x(hover) / W) * 100}%`, transform: "translateX(-50%)" }}>
          <div className="font-medium">{h.date}</div>
          <div className="num">{yLabel}: {h.value.toFixed(2)}</div>
          <div className="text-[var(--text-secondary)]">{h.label}</div>
        </div>
      )}
    </div>
  );
}
