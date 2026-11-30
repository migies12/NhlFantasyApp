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

/** How scoring is grouped for people: skater and goalie stats score separately. */
export const SCORING_SECTIONS: { id: "skater" | "goalie"; label: string; description: string; stats: ScorableStat[] }[] = [
  {
    id: "skater",
    label: "Skater scoring",
    description: "Points for forwards and defensemen.",
    stats: ["goals", "assists", "points", "plusMinus", "pim", "ppg", "ppa", "ppp", "shg", "shp", "gwg", "sog", "hits", "blocks", "fow", "fol", "takeaways", "giveaways", "toiMinutes", "ixg", "cfOnIce5v5"],
  },
  {
    id: "goalie",
    label: "Goalie scoring",
    description: "Points for goalies. Skater stats never count for goalies, and goalie stats never count for skaters.",
    stats: ["wins", "losses", "otl", "saves", "goalsAgainst", "shutouts"],
  },
];

/** Stats the scoring list knows about but the app doesn't load yet, so they always score 0 for now. */
export const NOT_TRACKED_YET: ReadonlySet<ScorableStat> = new Set<ScorableStat>(["ixg"]);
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

/** Hockey abbreviations for each scorable stat (the full name is in SCORABLE_STATS). */
export const STAT_ABBREV: Record<ScorableStat, string> = {
  goals: "G", assists: "A", points: "PTS", plusMinus: "+/-", pim: "PIM", ppg: "PPG", ppa: "PPA", ppp: "PPP",
  shg: "SHG", shp: "SHP", gwg: "GWG", sog: "SOG", hits: "HIT", blocks: "BLK", fow: "FOW", fol: "FOL",
  takeaways: "TK", giveaways: "GV", toiMinutes: "TOI", wins: "W", losses: "L", otl: "OTL", saves: "SV",
  goalsAgainst: "GA", shutouts: "SO", ixg: "ixG", cfOnIce5v5: "CF",
};

export interface PointsBreakdownItem {
  stat: ScorableStat;
  /** How many of the stat (minutes for toiMinutes). */
  count: number;
  /** Points per one of the stat under the rules. */
  weight: number;
  /** count × weight, rounded to 2 decimals. */
  points: number;
}

/**
 * Where a stat line's fantasy points came from: one item per scored stat the player actually has
 * (non-zero count), in scoring-list order. `total` equals fantasyPoints(line, rules).
 */
export function pointsBreakdown(line: StatLine, rules: ScoringRules): { items: PointsBreakdownItem[]; total: number } {
  const items: PointsBreakdownItem[] = [];
  for (const stat of Object.keys(SCORABLE_STATS) as ScorableStat[]) {
    const weight = rules[stat];
    const count = line[stat] ?? 0;
    if (!weight || !count) continue;
    items.push({ stat, count, weight, points: Math.round(count * weight * 100) / 100 });
  }
  return { items, total: fantasyPoints(line, rules) };
}
