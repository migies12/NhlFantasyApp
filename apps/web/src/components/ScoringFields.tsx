"use client";
import { NOT_TRACKED_YET, SCORABLE_STATS, SCORING_SECTIONS, type ScorableStat } from "@nhl/stats";

/** Point-value inputs, split into a skater section and a separate goalie section. */
export function ScoringFields({ value, onChange, inputClassName }: { value: (k: ScorableStat) => string; onChange: (k: ScorableStat, v: string) => void; inputClassName: string }) {
  return (
    <div className="space-y-6">
      {SCORING_SECTIONS.map((section) => (
        <fieldset key={section.id} className="panel">
          <legend className="section-title float-left w-full">{section.label}</legend>
          <p className="clear-both mb-3 pt-1 text-sm text-[var(--text-secondary)]">{section.description}</p>
          <div className="grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-2">
            {section.stats.map((k) => {
              const untracked = NOT_TRACKED_YET.has(k);
              return (
                <label key={k} className={`flex items-center justify-between gap-3 rounded-xl px-2.5 py-1 text-sm ${untracked ? "text-[var(--text-secondary)]" : ""} ${Number(value(k)) ? "bg-[var(--action-soft)] font-semibold" : "hover:bg-[var(--surface-2)]"}`} title={untracked ? "Not tracked yet, so it scores 0 for now" : undefined}>
                  <span>
                    {SCORABLE_STATS[k]}
                    {untracked && <span className="ml-1 text-xs">(not tracked yet)</span>}
                  </span>
                  <input type="number" step="0.05" value={value(k)} placeholder="0" onChange={(e) => onChange(k, e.target.value)} className={`${inputClassName} num w-24 text-right font-display text-base font-bold`} />
                </label>
              );
            })}
          </div>
        </fieldset>
      ))}
    </div>
  );
}
