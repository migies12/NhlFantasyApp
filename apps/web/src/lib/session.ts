import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "./auth";
import { getDb } from "./db";

export type CurrentUser = { id: string; name: string; email: string; image: string | null };

/** The signed-in user for this request, or null. Cached per request. */
export const getUser = cache(async (): Promise<CurrentUser | null> => {
  if (!getDb()) return null;
  const s = await auth.api.getSession({ headers: await headers() });
  return s ? { id: s.user.id, name: s.user.name, email: s.user.email, image: s.user.image ?? null } : null;
});

export async function requireUser(returnTo: string): Promise<CurrentUser> {
  const u = await getUser();
  if (!u) redirect(`/sign-in?next=${encodeURIComponent(returnTo)}`);
  return u;
}

/** Absolute origin of this request, for links people will share (invites). */
export async function requestOrigin(): Promise<string> {
  if (process.env.BETTER_AUTH_URL) return process.env.BETTER_AUTH_URL.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

/** Only allow same-site relative redirects after sign-in. */
export function safeNext(v: string | string[] | undefined): string {
  const s = Array.isArray(v) ? v[0] : v;
  return s && s.startsWith("/") && !s.startsWith("//") ? s : "/leagues";
}
