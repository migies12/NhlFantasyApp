import { LeagueError } from "./errors";

export interface InviteState {
  expiresAt: Date | null;
  maxUses: number | null;
  uses: number;
  revokedAt: Date | null;
}

export type InviteStatus = "active" | "expired" | "revoked" | "used_up";

export function inviteStatus(i: InviteState, now: Date): InviteStatus {
  if (i.revokedAt) return "revoked";
  if (i.expiresAt && i.expiresAt.getTime() <= now.getTime()) return "expired";
  if (i.maxUses !== null && i.uses >= i.maxUses) return "used_up";
  return "active";
}

export function assertInviteUsable(i: InviteState, now: Date): void {
  const s = inviteStatus(i, now);
  if (s === "revoked") throw new LeagueError("invite_revoked", "This invite link was turned off by the commissioner.");
  if (s === "expired") throw new LeagueError("invite_expired", "This invite link has expired.");
  if (s === "used_up") throw new LeagueError("invite_used_up", "This invite link has already been used the maximum number of times.");
}

const b64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** 192 bits of randomness, URL safe. Uses Web Crypto so it runs on Node, edge and React Native. */
export function newInviteToken(): string {
  return b64url(crypto.getRandomValues(new Uint8Array(24)));
}

export async function hashInviteToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return b64url(new Uint8Array(digest));
}
