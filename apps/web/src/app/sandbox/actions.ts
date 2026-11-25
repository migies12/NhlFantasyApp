"use server";
import { autopickUntil, sandboxAccountEmail, teamOf } from "@nhl/sandbox";
import { SANDBOX_PASSWORD } from "@nhl/sandbox/config";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { requireDb } from "@/lib/leagues";
import { requireSandbox } from "@/lib/sandbox";
import { getUser, safeNext } from "@/lib/session";

/** Signs in as another fake manager. Refuses outside the sandbox and for any non-sandbox account. */
export async function actAsAction(f: FormData) {
  requireSandbox();
  const db = requireDb();
  const email = await sandboxAccountEmail(db, String(f.get("userId") ?? ""));
  if (!email) throw new Error("That isn't a sandbox account.");
  const h = await headers();
  await auth.api.signOut({ headers: h }).catch(() => {});
  await auth.api.signInEmail({ body: { email, password: SANDBOX_PASSWORD }, headers: h });
  revalidatePath("/", "layout");
  redirect(safeNext(String(f.get("next") ?? "") || undefined));
}

/** Drafts for the other teams until the signed-in manager's team is on the clock (or to the end). */
export async function autopickAction(f: FormData) {
  requireSandbox();
  const user = await getUser();
  if (!user) redirect("/sign-in?next=/sandbox");
  const db = requireDb();
  const leagueId = String(f.get("leagueId") ?? "");
  const mode = String(f.get("mode"));
  if (mode === "one") await autopickUntil(db, leagueId, null, { max: 1 });
  else if (mode === "end") await autopickUntil(db, leagueId, null);
  else {
    const mine = await teamOf(db, leagueId, user.id);
    if (mine) await autopickUntil(db, leagueId, mine.id);
  }
  revalidatePath("/", "layout");
}
