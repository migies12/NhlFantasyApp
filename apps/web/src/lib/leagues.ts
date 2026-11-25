import "server-only";
import type { Db } from "@nhl/db";
import { isLeagueError } from "@nhl/league";
import { getDb } from "./db";

export type ActionResult<T = undefined> = { ok: true; data?: T; error?: undefined } | { ok: false; error: string };

export function requireDb(): Db {
  const db = getDb();
  if (!db) throw new Error("DATABASE_URL is not set.");
  return db;
}

/** Runs a league use case and turns rule violations into a message the form can show. */
export async function run<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (e) {
    if (isLeagueError(e)) return { ok: false, error: e.message };
    console.error(e);
    return { ok: false, error: "Something went wrong. Try again." };
  }
}
