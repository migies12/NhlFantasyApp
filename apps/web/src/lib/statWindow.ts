import "server-only";
import { gamesOnDate, goalieSeasonTable, seasonsWithTotals, seasonTotalsTable, teams, type Db } from "@nhl/db";
import { seasonForDate } from "@nhl/api";
import type { GoalieRow } from "@/components/GoalieExplorer";
import type { SkaterRow } from "@/components/SkaterExplorer";
import { seasonLabel, todayEastern } from "./db";
import { skaterRows } from "./skaters";

/**
 * Which stats a player table shows: this season, a recent window (last N days of this season),
 * or a past season from the NHL's season totals. Read from the `stats` URL parameter
 * ("season", "l30", "l15", "l7" or a season id like "20252026"); the old `season` parameter still works.
 */
export type StatWindow =
  | { kind: "season"; season: number }
  | { kind: "recent"; season: number; days: number; since: string }
  | { kind: "past"; season: number };

export const RECENT = [30, 15, 7] as const;

export interface WindowOption { value: string; label: string }

function addDays(date: string, days: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export async function readStatWindow(db: Db, sp: Record<string, string | string[] | undefined>) {
  const current = seasonForDate(new Date());
  const past = (await seasonsWithTotals(db)).filter((s) => s < current);
  const raw = one(sp.stats) ?? one(sp.season) ?? "season";
  let window: StatWindow = { kind: "season", season: current };
  const recent = /^l(\d+)$/.exec(raw);
  if (recent && RECENT.includes(Number(recent[1]) as (typeof RECENT)[number])) {
    const days = Number(recent[1]);
    // "Last 30 days" includes today, so it starts 29 days back.
    window = { kind: "recent", season: current, days, since: addDays(todayEastern(), -(days - 1)) };
  } else if (/^\d{8}$/.test(raw) && past.includes(Number(raw))) {
    window = { kind: "past", season: Number(raw) };
  }
  const options: WindowOption[] = [
    { value: "season", label: `This season (${seasonLabel(current)})` },
    ...RECENT.map((d) => ({ value: `l${d}`, label: `Last ${d} days` })),
    ...past.map((s) => ({ value: String(s), label: `${seasonLabel(s)} season` })),
  ];
  const value = window.kind === "season" ? "season" : window.kind === "recent" ? `l${window.days}` : String(window.season);
  return { window, options, value };
}

export function windowLabel(w: StatWindow) {
  if (w.kind === "recent") return `Last ${w.days} days`;
  return `${seasonLabel(w.season)} regular season`;
}

/** Logos by abbreviation, for past-season rows (a traded player's "TOR, BOS" gets none). */
async function logos(db: Db) {
  const rows = await db.select({ abbrev: teams.abbrev, logo: teams.logoUrl }).from(teams);
  const m = new Map(rows.map((t) => [t.abbrev, t.logo]));
  return (team: string | null) => (team ? (m.get(team) ?? null) : null);
}

/** Skater rows for a window. Past seasons lack units, special-teams TOI and 5v5 numbers (`limited`). */
export async function windowSkaters(db: Db, w: StatWindow): Promise<SkaterRow[]> {
  if (w.kind !== "past") return skaterRows(db, w.season, undefined, w.kind === "recent" ? w.since : undefined);
  const [rows, logo] = await Promise.all([seasonTotalsTable(db, w.season), logos(db)]);
  return rows
    .filter((r) => r.position !== "G")
    .map((r) => ({
      ...r,
      team: r.teams,
      teamLogo: logo(r.teams),
      units: [],
      ppToi: 0,
      shToi: 0,
      cf5v5: 0, ca5v5: 0, gf5v5: 0, ga5v5: 0, sf5v5: 0, sa5v5: 0, toi5v5: 0,
      limited: true,
    }));
}

export async function windowGoalies(db: Db, w: StatWindow): Promise<GoalieRow[]> {
  if (w.kind !== "past") return goalieSeasonTable(db, w.season, 2, w.kind === "recent" ? w.since : undefined);
  const [rows, logo] = await Promise.all([seasonTotalsTable(db, w.season), logos(db)]);
  return rows
    .filter((r) => r.position === "G" && r.gp > 0)
    .map((r) => ({
      ...r,
      team: r.teams,
      teamLogo: logo(r.teams),
      gs: r.gamesStarted ?? 0,
      wins: r.wins ?? 0,
      losses: r.losses ?? 0,
      otl: r.otl ?? 0,
      shotsAgainst: r.shotsAgainst ?? 0,
      saves: r.saves ?? 0,
      goalsAgainst: r.goalsAgainst ?? 0,
      shutouts: r.shutouts ?? 0,
    }));
}

/** "Plays on" filter: `day` is "today", "tomorrow" or a date. Returns null when not filtering. */
export async function readPlayingDay(db: Db, sp: Record<string, string | string[] | undefined>) {
  const raw = one(sp.day);
  if (!raw) return null;
  const today = todayEastern();
  const date = raw === "today" ? today : raw === "tomorrow" ? addDays(today, 1) : /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : null;
  if (!date) return null;
  return { value: raw, date, games: await gamesOnDate(db, date) };
}
export type PlayingDay = NonNullable<Awaited<ReturnType<typeof readPlayingDay>>>;
