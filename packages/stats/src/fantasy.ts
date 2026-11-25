/**
 * Custom fantasy scoring. A rule set is just a weight per stat, so any
 * league format (and stats the big apps don't offer) can be scored.
 */

export const SCORABLE_STATS = {
  goals: "Goals",
  assists: "Assists",
  points: "Points",
  plusMinus: "Plus/minus",
  pim: "Penalty minutes",
  ppg: "Power-play goals",
  ppa: "Power-play assists",
  ppp: "Power-play points",
  shg: "Short-handed goals",
  shp: "Short-handed points",
  gwg: "Game-winning goals",
  sog: "Shots on goal",
  hits: "Hits",
  blocks: "Blocked shots",
  fow: "Faceoffs won",
  fol: "Faceoffs lost",
  takeaways: "Takeaways",
  giveaways: "Giveaways",
  toiMinutes: "Time on ice (minutes)",
  // goalies
  wins: "Wins",
  losses: "Losses",
  otl: "Overtime losses",
  saves: "Saves",
  goalsAgainst: "Goals against",
  shutouts: "Shutouts",
  // advanced (computed by us, not offered by most apps)
  ixg: "Individual expected goals",
  cfOnIce5v5: "5v5 on-ice shot attempts for",
} as const;

export type ScorableStat = keyof typeof SCORABLE_STATS;
export type StatLine = Partial<Record<ScorableStat, number>>;
export type ScoringRules = Partial<Record<ScorableStat, number>>;

export const PRESETS: Record<string, { label: string; rules: ScoringRules }> = {
  points: {
    label: "Typical points league",
    rules: { goals: 2, assists: 1, ppp: 0.5, shp: 0.5, sog: 0.1, hits: 0.1, blocks: 0.1, wins: 2, saves: 0.1, goalsAgainst: -1, shutouts: 2 },
  },
  banger: {
    label: "Banger league (peripherals heavy)",
    rules: { goals: 3, assists: 2, ppp: 1, sog: 0.4, hits: 0.5, blocks: 0.5, pim: 0.25, wins: 3, saves: 0.2, goalsAgainst: -1, shutouts: 3 },
  },
};

export function fantasyPoints(line: StatLine, rules: ScoringRules): number {
  let total = 0;
  for (const [stat, weight] of Object.entries(rules) as [ScorableStat, number][]) {
    total += (line[stat] ?? 0) * weight;
  }
  return Math.round(total * 100) / 100;
}

/** Score and rank many players at once. */
export function rankByFantasyPoints<T extends { line: StatLine }>(rows: T[], rules: ScoringRules) {
  return rows
    .map((r) => ({ ...r, fantasyPoints: fantasyPoints(r.line, rules) }))
    .sort((a, b) => b.fantasyPoints - a.fantasyPoints)
    .map((r, i) => ({ ...r, rank: i + 1 }));
}
