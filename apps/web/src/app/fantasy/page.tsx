"use client";
import { PRESETS, SCORABLE_STATS, type ScorableStat } from "@nhl/stats";
import { useScoringRules } from "@/lib/scoring";

export default function FantasyScoringPage() {
  const [rules, setRules] = useScoringRules();
  const set = (k: ScorableStat, v: string) => {
    const next = { ...rules };
    if (v === "" || Number(v) === 0) delete next[k];
    else next[k] = Number(v);
    setRules(next);
  };
  return (
    <div className="max-w-2xl">
      <h1 className="mb-1 text-2xl font-semibold tracking-tight">Fantasy scoring</h1>
      <p className="mb-4 text-sm text-[var(--text-secondary)]">
        Set a point value for any stat, including ones the big apps don&apos;t offer. The FPTS column on the Skaters page updates right away. Saved in this browser.
      </p>
      <div className="mb-4 flex gap-2 text-sm">
        {Object.entries(PRESETS).map(([k, p]) => (
          <button key={k} onClick={() => setRules(p.rules)} className="rounded border border-[var(--grid)] px-2 py-1">Load: {p.label}</button>
        ))}
        <button onClick={() => setRules({})} className="rounded border border-[var(--grid)] px-2 py-1">Clear</button>
      </div>
      <div className="grid grid-cols-1 gap-x-8 gap-y-2 sm:grid-cols-2">
        {(Object.entries(SCORABLE_STATS) as [ScorableStat, string][]).map(([k, label]) => (
          <label key={k} className="flex items-center justify-between gap-3 text-sm">
            <span>{label}</span>
            <input type="number" step="0.05" value={rules[k] ?? ""} placeholder="0" onChange={(e) => set(k, e.target.value)}
              className="num w-24 rounded border border-[var(--grid)] bg-transparent px-2 py-1 text-right" />
          </label>
        ))}
      </div>
      <p className="mt-4 text-xs text-[var(--text-secondary)]">Goalie and power-play-assist stats are stored per game already; their FPTS support arrives with the goalie explorer.</p>
    </div>
  );
}
