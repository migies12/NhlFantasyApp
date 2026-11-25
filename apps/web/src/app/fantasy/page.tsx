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
      <h1 className="page-title">Fantasy scoring</h1>
      <p className="lede mb-6 mt-2 text-sm">
        Set a point value for any stat, including ones the big apps don&apos;t offer. The FPTS column on the Skaters page updates right away. Saved in this browser.
      </p>
      <div className="mb-4 flex flex-wrap gap-2 text-sm">
        {Object.entries(PRESETS).map(([k, p]) => (
          <button key={k} onClick={() => setRules(p.rules)} className="ctl">Load {p.label.toLowerCase()}</button>
        ))}
        <button onClick={() => setRules({})} className="ctl">Clear all</button>
      </div>
      <div className="panel panel-blue grid grid-cols-1 gap-x-8 gap-y-2.5 sm:grid-cols-2">
        {(Object.entries(SCORABLE_STATS) as [ScorableStat, string][]).map(([k, label]) => (
          <label key={k} className="flex items-center justify-between gap-3 text-sm">
            <span>{label}</span>
            <input type="number" step="0.05" value={rules[k] ?? ""} placeholder="0" onChange={(e) => set(k, e.target.value)}
              className="ctl num w-24 text-right" />
          </label>
        ))}
      </div>
      <p className="mt-4 text-xs text-[var(--text-secondary)]">Goalie and power-play-assist stats are stored per game already; their FPTS support arrives with the goalie explorer.</p>
    </div>
  );
}
