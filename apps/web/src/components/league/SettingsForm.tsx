"use client";
import { ROSTER_SLOTS, type LeagueSettings, type RosterSlot } from "@nhl/league/rules";
import { useActionState } from "react";
import { updateSettingsAction } from "@/app/leagues/actions";
import { FormError, inputCls, primaryBtnCls } from "../ui";

export function SettingsForm({ leagueId, name, settings, teamCount }: { leagueId: string; name: string; settings: LeagueSettings; teamCount: number }) {
  const [state, action, pending] = useActionState(updateSettingsAction.bind(null, leagueId), null);
  return (
    <form action={action} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm">
          League name
          <input name="name" defaultValue={name} required maxLength={60} className={inputCls} />
        </label>
        <label className="text-sm">
          Number of teams
          <select name="maxTeams" defaultValue={settings.maxTeams} className={inputCls}>
            {Array.from({ length: 19 }, (_, i) => i + 2).filter((n) => n >= teamCount).map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
      </div>
      <label className="block text-sm sm:w-1/2">
        Waiver period after a drop
        <select name="waiverDays" defaultValue={settings.waivers.periodDays} className={inputCls}>
          {[0, 1, 2, 3, 4, 5, 6, 7].map((d) => <option key={d} value={d}>{d === 0 ? "None (straight to free agency)" : `${d} day${d === 1 ? "" : "s"}`}</option>)}
        </select>
      </label>
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Roster spots per team</legend>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {(Object.entries(ROSTER_SLOTS) as [RosterSlot, string][]).map(([slot, label]) => (
            <label key={slot} className="text-sm">
              {label}
              <input name={`roster.${slot}`} type="number" min={0} max={10} defaultValue={settings.roster[slot]} className={`${inputCls} num`} />
            </label>
          ))}
        </div>
        <p className="mt-2 text-xs text-[var(--text-secondary)]">Saved now and used when the draft and lineups arrive.</p>
      </fieldset>
      <div className="flex items-center gap-3">
        <button disabled={pending} className={primaryBtnCls}>{pending ? "Saving…" : "Save settings"}</button>
        {state?.ok && <span className="text-sm text-[var(--text-secondary)]">Saved.</span>}
      </div>
      <FormError error={state?.ok === false ? state.error : null} />
    </form>
  );
}
