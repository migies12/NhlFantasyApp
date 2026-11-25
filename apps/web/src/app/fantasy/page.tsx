"use client";
import { PRESETS, type ScorableStat } from "@nhl/stats";
import { ScoringFields } from "@/components/ScoringFields";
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
    <div className="max-w-4xl">
      <h1 className="page-title">Fantasy scoring</h1>
      <p className="lede mb-6 mt-2 text-sm">
        Set a point value for any stat, including ones the big apps don&apos;t offer. Skaters and goalies are scored separately. The FPTS columns on the Players page update right away. Saved in this browser.
      </p>
      <div className="mb-4 flex flex-wrap gap-2 text-sm">
        {Object.entries(PRESETS).map(([k, p]) => (
          <button key={k} onClick={() => setRules(p.rules)} className="btn">Load {p.label.toLowerCase()}</button>
        ))}
        <button onClick={() => setRules({})} className="btn btn-ghost">Clear all</button>
      </div>
      <ScoringFields value={(k) => (rules[k] === undefined ? "" : String(rules[k]))} onChange={set} inputClassName="ctl" />
      <p className="mt-4 text-xs text-[var(--text-secondary)]">Stats marked &ldquo;not tracked yet&rdquo; always score 0 for now, because that data isn&apos;t loaded yet.</p>
    </div>
  );
}
