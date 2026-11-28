"use server";
import {
  acceptInvite, createInvite, createLeague, renameTeam, revokeInvite, updateLeagueSettings, updateScoring,
  ROSTER_SLOTS, type RosterSlot,
} from "@nhl/league";
import { PRESETS } from "@nhl/stats";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireDb, run, type ActionResult } from "@/lib/leagues";
import { requireUser } from "@/lib/session";

export async function createLeagueAction(_: ActionResult | null, f: FormData): Promise<ActionResult> {
  const user = await requireUser("/leagues");
  const preset = PRESETS[String(f.get("preset"))] ?? PRESETS.points!;
  const res = await run(() =>
    createLeague(requireDb(), user.id, {
      name: String(f.get("name") ?? ""),
      teamName: String(f.get("teamName") ?? ""),
      maxTeams: Number(f.get("maxTeams")),
      scoring: preset.rules,
    }),
  );
  if (!res.ok) return res;
  redirect(`/leagues/${res.data}`);
}

export async function createInviteAction(leagueId: string, _: unknown, f: FormData): Promise<ActionResult<{ token: string }>> {
  const user = await requireUser(`/leagues/${leagueId}`);
  const days = String(f.get("expires"));
  const uses = String(f.get("maxUses"));
  const res = await run(() =>
    createInvite(requireDb(), leagueId, user.id, {
      expiresInDays: days === "never" ? null : Number(days),
      maxUses: uses === "unlimited" ? null : Number(uses),
    }),
  );
  revalidatePath(`/leagues/${leagueId}`);
  return res.ok ? { ok: true, data: { token: res.data!.token } } : res;
}

export async function revokeInviteAction(leagueId: string, inviteId: string) {
  const user = await requireUser(`/leagues/${leagueId}`);
  const res = await run(() => revokeInvite(requireDb(), inviteId, user.id));
  revalidatePath(`/leagues/${leagueId}`);
  return res;
}

export async function renameTeamAction(leagueId: string, teamId: string, _: unknown, f: FormData): Promise<ActionResult> {
  const user = await requireUser(`/leagues/${leagueId}`);
  const res = await run(() => renameTeam(requireDb(), teamId, user.id, String(f.get("name") ?? "")));
  revalidatePath(`/leagues/${leagueId}`);
  return res.ok ? { ok: true } : res;
}

export async function updateSettingsAction(leagueId: string, _: unknown, f: FormData): Promise<ActionResult> {
  const user = await requireUser(`/leagues/${leagueId}/settings`);
  const roster = Object.fromEntries((Object.keys(ROSTER_SLOTS) as RosterSlot[]).map((s) => [s, Number(f.get(`roster.${s}`))]));
  const res = await run(() =>
    updateLeagueSettings(requireDb(), leagueId, user.id, {
      name: String(f.get("name") ?? ""),
      settings: { maxTeams: Number(f.get("maxTeams")), roster: roster as Record<RosterSlot, number>, waivers: { periodDays: Number(f.get("waiverDays")) }, h2h: { playoffTeams: Number(f.get("playoffTeams")), weeksPerRound: Number(f.get("weeksPerRound")), oddTeams: String(f.get("oddTeams")) as "bye" | "median", allowTies: f.get("allowTies") === "on" }, trades: { review: String(f.get("tradeReview") ?? "none") as "none" | "commissioner" } },
    }),
  );
  revalidatePath(`/leagues/${leagueId}`, "layout");
  return res.ok ? { ok: true } : res;
}

export async function updateScoringAction(leagueId: string, rules: Record<string, number>): Promise<ActionResult<{ effectiveFrom: string }>> {
  const user = await requireUser(`/leagues/${leagueId}/settings`);
  const res = await run(() => updateScoring(requireDb(), leagueId, user.id, rules));
  revalidatePath(`/leagues/${leagueId}`, "layout");
  return res;
}

export async function acceptInviteAction(token: string, _: unknown, f: FormData): Promise<ActionResult> {
  const user = await requireUser(`/invite/${token}`);
  const res = await run(() => acceptInvite(requireDb(), token, user.id, String(f.get("teamName") ?? "")));
  if (!res.ok) return res;
  redirect(`/leagues/${res.data!.leagueId}`);
}
