/** Pure head-to-head season rules: scoring weeks and the matchup schedule. */
import { LeagueError } from "./errors";
import type { H2HSettings } from "./settings";

export interface ScoringWeek {
  week: number;
  /** YYYY-MM-DD, inclusive */
  start: string;
  end: string;
  kind: "regular" | "playoff";
  /** Days in the week with at least one NHL game. */
  gameDays: number;
}

const DAY = 86_400_000;
const toDate = (d: string) => new Date(`${d}T00:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);
export const addDaysIso = (d: string, n: number) => iso(new Date(toDate(d).getTime() + n * DAY));
/** Monday of the week containing d. */
export const mondayOf = (d: string) => addDaysIso(d, -((toDate(d).getUTCDay() + 6) % 7));
export const sundayOf = (d: string) => addDaysIso(mondayOf(d), 6);

/** A week with fewer game days than this (the holiday break, the trade-deadline lull) joins its neighbour. */
export const MIN_GAME_DAYS = 3;

/**
 * Monday-to-Sunday weeks from `start` to the last NHL regular-season game day. The first week runs from
 * `start` to that Sunday. A thin week is folded into the week before it (or after it, for the first).
 */
export function buildScoringWeeks(gameDays: string[], start: string): Omit<ScoringWeek, "week" | "kind">[] {
  const days = [...new Set(gameDays)].filter((d) => d >= start).sort();
  if (days.length === 0) throw new LeagueError("invalid_input", "There are no NHL games left after that start date.");
  const byWeek = new Map<string, string[]>();
  for (const d of days) {
    const m = mondayOf(d);
    byWeek.set(m, [...(byWeek.get(m) ?? []), d]);
  }
  let weeks = [...byWeek.entries()].map(([m, ds]) => ({ start: m < start ? start : m, end: sundayOf(m), gameDays: ds.length }));
  for (let i = 0; i < weeks.length; i++) {
    const w = weeks[i]!;
    if (w.gameDays >= MIN_GAME_DAYS || weeks.length === 1) continue;
    const into = i > 0 ? i - 1 : i + 1;
    const t = weeks[into]!;
    weeks[into] = { start: t.start < w.start ? t.start : w.start, end: t.end > w.end ? t.end : w.end, gameDays: t.gameDays + w.gameDays };
    weeks = weeks.filter((_, j) => j !== i);
    i = -1; // rescan: a merge can leave another thin week next to it
  }
  return weeks;
}

/** Playoff size actually used: never more teams than the league has (falls back to the largest allowed size). */
export function effectivePlayoffTeams(h2h: H2HSettings, teamCount: number): number {
  return [8, 6, 4, 2, 0].find((n) => n <= h2h.playoffTeams && n <= teamCount) ?? 0;
}

/** Scoring weeks the playoffs need: one or two per round. */
export function playoffWeekCount(h2h: H2HSettings): number {
  if (h2h.playoffTeams === 0) return 0;
  return Math.ceil(Math.log2(h2h.playoffTeams)) * h2h.weeksPerRound;
}

/** Marks the last weeks as playoffs; at least one regular week must remain. */
export function splitSeason(weeks: Omit<ScoringWeek, "week" | "kind">[], h2h: H2HSettings): ScoringWeek[] {
  const po = playoffWeekCount(h2h);
  if (weeks.length - po < 1) {
    throw new LeagueError("invalid_input", `Only ${weeks.length} weeks are left in the NHL season, too few for ${po} playoff weeks. Pick fewer playoff teams or an earlier start.`);
  }
  return weeks.map((w, i) => ({ ...w, week: i + 1, kind: i >= weeks.length - po ? "playoff" : "regular" }));
}

export interface Pairing {
  home: string;
  /** null = the home team has a bye (or plays the league median) */
  away: string | null;
}

/**
 * Round robin by the circle method: everyone meets everyone once before anyone repeats,
 * then the cycle repeats with home and away swapped. Odd counts get one bye per week.
 */
export function roundRobin(teamIds: string[], weeks: number): Pairing[][] {
  if (teamIds.length < 2) throw new LeagueError("invalid_input", "A schedule needs at least two teams.");
  const slots: (string | null)[] = teamIds.length % 2 ? [...teamIds, null] : [...teamIds];
  const n = slots.length;
  const rounds: Pairing[][] = [];
  let ring = slots.slice(1);
  for (let r = 0; r < n - 1; r++) {
    const order = [slots[0]!, ...ring];
    const round: Pairing[] = [];
    for (let i = 0; i < n / 2; i++) {
      const a = order[i]!, b = order[n - 1 - i]!;
      if (a === null || b === null) round.push({ home: (a ?? b)!, away: null });
      else round.push(i === 0 && r % 2 ? { home: b, away: a } : { home: a, away: b });
    }
    rounds.push(round);
    ring = [ring.at(-1)!, ...ring.slice(0, -1)];
  }
  return Array.from({ length: weeks }, (_, w) => {
    const round = rounds[w % rounds.length]!;
    const flip = Math.floor(w / rounds.length) % 2 === 1;
    return round.map((p) => (flip && p.away ? { home: p.away, away: p.home } : p));
  });
}
