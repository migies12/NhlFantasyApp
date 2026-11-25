import { SCORABLE_STATS, type ScorableStat, type ScoringRules } from "@nhl/stats";
import { LeagueError } from "./errors";

export const MAX_WEIGHT = 100;

/** Keeps known stats with non-zero finite weights; rejects anything else. */
export function parseScoringRules(input: unknown): ScoringRules {
  if (!input || typeof input !== "object") throw new LeagueError("invalid_input", "Scoring rules are missing.");
  const out: ScoringRules = {};
  for (const [stat, value] of Object.entries(input)) {
    if (!(stat in SCORABLE_STATS)) throw new LeagueError("invalid_input", `Unknown stat: ${stat}.`);
    if (value === "" || value === null || value === undefined) continue;
    const n = Number(value);
    if (!Number.isFinite(n) || Math.abs(n) > MAX_WEIGHT) {
      throw new LeagueError("invalid_input", `${SCORABLE_STATS[stat as ScorableStat]} must be a number between -${MAX_WEIGHT} and ${MAX_WEIGHT}.`);
    }
    if (n !== 0) out[stat as ScorableStat] = Math.round(n * 1000) / 1000;
  }
  if (Object.keys(out).length === 0) throw new LeagueError("invalid_input", "Give at least one stat a point value.");
  return out;
}

export interface ScoringVersion {
  rules: ScoringRules;
  /** YYYY-MM-DD */
  effectiveFrom: string;
}

/** The rules in force on a given day (YYYY-MM-DD). Before the first version, the first version applies. */
export function scoringForDate<T extends ScoringVersion>(versions: T[], day: string): T | undefined {
  const sorted = [...versions].sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));
  let current = sorted[0];
  for (const v of sorted) if (v.effectiveFrom <= day) current = v;
  return current;
}

/** First day a league's scoring covers: Sep 1 of the season's start year (preseason included). */
export function seasonStartDay(season: number): string {
  return `${String(season).slice(0, 4)}-09-01`;
}

export const isoDay = (d: Date) => d.toISOString().slice(0, 10);
