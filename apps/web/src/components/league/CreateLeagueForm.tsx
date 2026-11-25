"use client";
import { PRESETS } from "@nhl/stats";
import { useActionState } from "react";
import { createLeagueAction } from "@/app/leagues/actions";
import { FormError, inputCls, primaryBtnCls } from "../ui";

export function CreateLeagueForm({ defaultTeamName }: { defaultTeamName: string }) {
  const [state, action, pending] = useActionState(createLeagueAction, null);
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-2">
      <label className="text-sm">
        League name
        <input name="name" required maxLength={60} placeholder="Saturday Beer League" className={inputCls} />
      </label>
      <label className="text-sm">
        Your team name
        <input name="teamName" required maxLength={60} defaultValue={defaultTeamName} className={inputCls} />
      </label>
      <label className="text-sm">
        Number of teams
        <select name="maxTeams" defaultValue="10" className={inputCls}>
          {Array.from({ length: 19 }, (_, i) => i + 2).map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
      </label>
      <label className="text-sm">
        Starting scoring
        <select name="preset" defaultValue="points" className={inputCls}>
          {Object.entries(PRESETS).map(([k, p]) => <option key={k} value={k}>{p.label}</option>)}
        </select>
      </label>
      <div className="sm:col-span-2 flex items-center gap-3">
        <button disabled={pending} className={primaryBtnCls}>{pending ? "Creating…" : "Create league"}</button>
        <span className="text-xs text-[var(--text-secondary)]">You can change every stat&apos;s points afterwards.</span>
      </div>
      <div className="sm:col-span-2"><FormError error={state?.ok === false ? state.error : null} /></div>
    </form>
  );
}
