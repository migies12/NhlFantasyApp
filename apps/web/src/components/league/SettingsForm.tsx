"use client";
import { PLAYOFF_TEAM_CHOICES, ROSTER_SLOTS, type LeagueSettings, type RosterSlot } from "@nhl/league/rules";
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
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm">
          Waiver period after a drop
          <select name="waiverDays" defaultValue={settings.waivers.periodDays} className={inputCls}>
            {[0, 1, 2, 3, 4, 5, 6, 7].map((d) => <option key={d} value={d}>{d === 0 ? "None (straight to free agency)" : `${d} day${d === 1 ? "" : "s"}`}</option>)}
          </select>
        </label>
        <label className="text-sm">
          Trades
          <select name="tradeReview" defaultValue={settings.trades.review} className={inputCls}>
            <option value="none">Go through when the other manager accepts</option>
            <option value="commissioner">The commissioner approves or vetoes each one</option>
          </select>
        </label>
      </div>
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Head-to-head season</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm">
            Playoff teams
            <select name="playoffTeams" defaultValue={settings.h2h.playoffTeams} className={inputCls}>
              {PLAYOFF_TEAM_CHOICES.map((n) => <option key={n} value={n}>{n === 0 ? "No playoffs" : `${n} teams`}</option>)}
            </select>
          </label>
          <label className="text-sm">
            Weeks per playoff round
            <select name="weeksPerRound" defaultValue={settings.h2h.weeksPerRound} className={inputCls}>
              <option value="1">1 week</option>
              <option value="2">2 weeks</option>
            </select>
          </label>
          <label className="text-sm">
            Odd number of teams
            <select name="oddTeams" defaultValue={settings.h2h.oddTeams} className={inputCls}>
              <option value="bye">One team has a bye each week</option>
              <option value="median">That team plays the league median score</option>
            </select>
          </label>
          <label className="flex items-center gap-2 self-end pb-2 text-sm">
            <input type="checkbox" name="allowTies" defaultChecked={settings.h2h.allowTies} /> Allow tied weeks (half a win each)
          </label>
        </div>
        <p className="mt-2 text-xs text-[var(--text-secondary)]">Locked once week 1 starts.</p>
      </fieldset>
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
