"use client";
import { useActionState, useState, useTransition } from "react";
import { createInviteAction, revokeInviteAction } from "@/app/leagues/actions";
import { btnCls, FormError, inputCls, primaryBtnCls } from "../ui";

type Invite = { id: string; createdAt: Date; expiresAt: Date | null; maxUses: number | null; uses: number; status: string };

const STATUS: Record<string, string> = { active: "Active", expired: "Expired", revoked: "Turned off", used_up: "Used up" };

export function InvitePanel({ leagueId, origin, invites, full }: { leagueId: string; origin: string; invites: Invite[]; full: boolean }) {
  const [state, action, pending] = useActionState(createInviteAction.bind(null, leagueId), null);
  const [copied, setCopied] = useState(false);
  const [revoking, startRevoke] = useTransition();
  const link = state?.ok && state.data ? `${origin}/invite/${state.data.token}` : null;

  return (
    <div className="space-y-4">
      {full && <p className="text-sm text-[var(--text-secondary)]">The league is full. Raise the number of teams in settings to invite more friends.</p>}
      <form action={action} className="flex flex-wrap items-end gap-3">
        <label className="text-sm">
          Expires
          <select name="expires" defaultValue="7" className={inputCls}>
            <option value="1">in 1 day</option>
            <option value="7">in 7 days</option>
            <option value="30">in 30 days</option>
            <option value="never">never</option>
          </select>
        </label>
        <label className="text-sm">
          Can be used
          <select name="maxUses" defaultValue="unlimited" className={inputCls}>
            <option value="1">once</option>
            <option value="5">5 times</option>
            <option value="unlimited">until the league is full</option>
          </select>
        </label>
        <button disabled={pending} className={primaryBtnCls}>{pending ? "Making link…" : "Make invite link"}</button>
      </form>
      <FormError error={state?.ok === false ? state.error : null} />
      {link && (
        <div className="rounded border border-[var(--action)] p-3 text-sm">
          <p className="mb-2">Send this link to your friends. Copy it now: for security it is only shown once.</p>
          <div className="flex gap-2">
            <input readOnly value={link} className={`${inputCls} font-mono text-xs`} onFocus={(e) => e.currentTarget.select()} />
            <button
              type="button"
              className={btnCls}
              onClick={async () => {
                await navigator.clipboard.writeText(link);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              }}
            >
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
        </div>
      )}
      {invites.length > 0 && (
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase tracking-wide text-[var(--text-muted)]">
            <tr><th className="py-1 font-normal">Made</th><th className="font-normal">Expires</th><th className="font-normal">Joined</th><th className="font-normal">Status</th><th /></tr>
          </thead>
          <tbody>
            {invites.map((i) => (
              <tr key={i.id} className="border-t border-[var(--grid)]">
                <td className="py-1.5">{new Date(i.createdAt).toLocaleDateString()}</td>
                <td>{i.expiresAt ? new Date(i.expiresAt).toLocaleDateString() : "Never"}</td>
                <td className="num">{i.uses}{i.maxUses ? ` / ${i.maxUses}` : ""}</td>
                <td>{STATUS[i.status] ?? i.status}</td>
                <td className="text-right">
                  {i.status === "active" && (
                    <button disabled={revoking} className="text-xs underline" onClick={() => startRevoke(async () => { await revokeInviteAction(leagueId, i.id); })}>
                      Turn off
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
