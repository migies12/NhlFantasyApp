"use client";
import { useActionState, useState } from "react";
import { renameTeamAction } from "@/app/leagues/actions";
import { FormError, inputCls } from "../ui";

export function RenameTeam({ leagueId, teamId, name }: { leagueId: string; teamId: string; name: string }) {
  const [editing, setEditing] = useState(false);
  const [state, action, pending] = useActionState(async (prev: unknown, f: FormData) => {
    const r = await renameTeamAction(leagueId, teamId, prev, f);
    if (r.ok) setEditing(false);
    return r;
  }, null);
  if (!editing) {
    return (
      <span>
        {name} <button onClick={() => setEditing(true)} className="ml-1 text-xs text-[var(--text-secondary)] underline">rename</button>
      </span>
    );
  }
  return (
    <form action={action} className="flex items-center gap-2">
      <input name="name" defaultValue={name} required maxLength={60} autoFocus className={`${inputCls} max-w-56`} />
      <button disabled={pending} className="text-xs underline">Save</button>
      <button type="button" onClick={() => setEditing(false)} className="text-xs text-[var(--text-secondary)] underline">Cancel</button>
      <FormError error={state && !state.ok ? state.error : null} />
    </form>
  );
}
