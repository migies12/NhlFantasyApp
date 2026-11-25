"use client";
import { PRESETS, SCORABLE_STATS, type ScorableStat, type ScoringRules } from "@nhl/stats";
import { useState, useTransition } from "react";
import { updateScoringAction } from "@/app/leagues/actions";
import { btnCls, FormError, inputCls, primaryBtnCls } from "../ui";

type Draft = Partial<Record<ScorableStat, string>>;
const toDraft = (r: ScoringRules): Draft => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, String(v)]));

export function ScoringEditor({ leagueId, rules, inSetup }: { leagueId: string; rules: ScoringRules; inSetup: boolean }) {
  const [draft, setDraft] = useState<Draft>(toDraft(rules));
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const save = () =>
    start(async () => {
      const payload = Object.fromEntries(Object.entries(draft).filter(([, v]) => v !== "" && v !== undefined).map(([k, v]) => [k, Number(v)]));
      const r = await updateScoringAction(leagueId, payload);
      setMsg(r.ok ? { ok: true, text: inSetup ? "Saved. It applies to the whole season." : `Saved. It applies from ${r.data!.effectiveFrom} on.` } : { ok: false, text: r.error });
    });

  return (
    <div className="space-y-4">
      <p className="text-sm text-[var(--text-secondary)]">
        {inSetup
          ? "The season hasn't started for this league, so changes apply to the whole season."
          : "Changes apply from today on. Earlier days keep the scoring they were played under."}
      </p>
      <div className="flex flex-wrap gap-2 text-sm">
        {Object.entries(PRESETS).map(([k, p]) => (
          <button key={k} type="button" onClick={() => setDraft(toDraft(p.rules))} className={btnCls}>Load: {p.label}</button>
        ))}
        <button type="button" onClick={() => setDraft({})} className={btnCls}>Clear</button>
      </div>
      <div className="grid grid-cols-1 gap-x-8 gap-y-2 sm:grid-cols-2">
        {(Object.entries(SCORABLE_STATS) as [ScorableStat, string][]).map(([k, label]) => (
          <label key={k} className="flex items-center justify-between gap-3 text-sm">
            <span>{label}</span>
            <input
              type="number"
              step="0.05"
              value={draft[k] ?? ""}
              placeholder="0"
              onChange={(e) => setDraft({ ...draft, [k]: e.target.value })}
              className={`${inputCls} num w-24 text-right`}
            />
          </label>
        ))}
      </div>
      <div className="flex items-center gap-3">
        <button onClick={save} disabled={pending} className={primaryBtnCls}>{pending ? "Saving…" : "Save scoring"}</button>
        {msg?.ok && <span className="text-sm text-[var(--text-secondary)]">{msg.text}</span>}
      </div>
      <FormError error={msg && !msg.ok ? msg.text : null} />
    </div>
  );
}
