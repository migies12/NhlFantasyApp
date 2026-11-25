"use client";
import { useActionState } from "react";
import { acceptInviteAction } from "@/app/leagues/actions";
import { FormError, inputCls, primaryBtnCls } from "../ui";

export function JoinLeagueForm({ token, defaultTeamName }: { token: string; defaultTeamName: string }) {
  const [state, action, pending] = useActionState(acceptInviteAction.bind(null, token), null);
  return (
    <form action={action} className="space-y-3">
      <label className="block text-sm">
        Your team name
        <input name="teamName" required maxLength={60} defaultValue={defaultTeamName} className={inputCls} />
      </label>
      <button disabled={pending} className={`${primaryBtnCls} w-full`}>{pending ? "Joining…" : "Join league"}</button>
      <FormError error={state?.ok === false ? state.error : null} />
    </form>
  );
}
