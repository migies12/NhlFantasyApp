import "server-only";
import { createDb, type Db } from "@nhl/db";
import { seasonForDate } from "@nhl/api";

let db: Db | null = null;

/** Returns null when DATABASE_URL isn't configured, so pages can show setup help. */
export function getDb(): Db | null {
  if (!process.env.DATABASE_URL) return null;
  db ??= createDb();
  return db;
}

export function seasonParam(v: string | string[] | undefined): number {
  const n = Number(Array.isArray(v) ? v[0] : v);
  return /^\d{8}$/.test(String(n)) ? n : seasonForDate(new Date());
}

export const seasonLabel = (s: number) => `${String(s).slice(0, 4)}-${String(s).slice(6)}`;

/** Today's date in North American Eastern time, which is how the NHL dates its games. */
export const todayEastern = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
