"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { LEAGUE_COOKIE } from "@/lib/leagueContext";

/** Leaves the league context: other pages stop showing the league bar. */
export async function leaveLeagueAction() {
  (await cookies()).delete(LEAGUE_COOKIE);
  redirect("/leagues");
}
