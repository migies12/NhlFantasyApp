/** Pure standings: records, points, streaks and tiebreakers from final regular-season matchups. */

export interface FinalMatchup {
  week: number;
  homeTeamId: string;
  awayTeamId: string | null;
  homePoints: number;
  /** For a bye: null. Versus the league median: the median score. */
  awayPoints: number | null;
  winnerTeamId: string | null;
  isTie: boolean;
}

export interface StandingRow {
  teamId: string;
  rank: number;
  wins: number;
  losses: number;
  ties: number;
  pct: number;
  pointsFor: number;
  pointsAgainst: number;
  /** e.g. "W3", "L1", "T1", or "" before any result */
  streak: string;
  gamesBack: number;
}

type Result = "W" | "L" | "T";

/** Stable per-league coin flip: the same teams always break the same way. */
function coin(seed: string, teamId: string): number {
  let h = 2166136261;
  for (const c of seed + teamId) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Win % (a tie is half a win), then: points for, head-to-head among the tied teams,
 * fewer points against, then a fixed coin flip.
 */
export function computeStandings(teamIds: string[], games: FinalMatchup[], seed: string): StandingRow[] {
  const rec = new Map(teamIds.map((t) => [t, { wins: 0, losses: 0, ties: 0, pf: 0, pa: 0, results: [] as { week: number; r: Result }[] }]));
  const add = (team: string, r: Result, pf: number, pa: number, week: number) => {
    const x = rec.get(team);
    if (!x) return;
    if (r === "W") x.wins++;
    else if (r === "L") x.losses++;
    else x.ties++;
    x.pf += pf;
    x.pa += pa;
    x.results.push({ week, r });
  };
  for (const g of games) {
    if (g.awayPoints === null) continue; // bye
    const res = (team: string): Result => (g.isTie ? "T" : g.winnerTeamId === team ? "W" : "L");
    add(g.homeTeamId, res(g.homeTeamId), g.homePoints, g.awayPoints, g.week);
    if (g.awayTeamId) add(g.awayTeamId, res(g.awayTeamId), g.awayPoints, g.homePoints, g.week);
  }
  const pct = (x: { wins: number; losses: number; ties: number }) => {
    const n = x.wins + x.losses + x.ties;
    return n ? (x.wins + x.ties / 2) / n : 0;
  };
  /** Head-to-head win % of `team` against the other teams in `group`. */
  const h2h = (team: string, group: Set<string>) => {
    let w = 0, n = 0;
    for (const g of games) {
      if (!g.awayTeamId || g.awayPoints === null) continue;
      const opp = g.homeTeamId === team ? g.awayTeamId : g.awayTeamId === team ? g.homeTeamId : null;
      if (!opp || !group.has(opp)) continue;
      n++;
      w += g.isTie ? 0.5 : g.winnerTeamId === team ? 1 : 0;
    }
    return n ? w / n : 0.5;
  };

  const sorted = [...teamIds].sort((a, b) => pct(rec.get(b)!) - pct(rec.get(a)!));
  // Break ties inside each group of equal win %.
  const out: string[] = [];
  for (let i = 0; i < sorted.length; ) {
    let j = i + 1;
    while (j < sorted.length && pct(rec.get(sorted[j]!)!) === pct(rec.get(sorted[i]!)!)) j++;
    const group = sorted.slice(i, j);
    const set = new Set(group);
    group.sort(
      (a, b) =>
        r2(rec.get(b)!.pf) - r2(rec.get(a)!.pf) ||
        h2h(b, set) - h2h(a, set) ||
        r2(rec.get(a)!.pa) - r2(rec.get(b)!.pa) ||
        coin(seed, a) - coin(seed, b),
    );
    out.push(...group);
    i = j;
  }

  const leader = rec.get(out[0]!)!;
  return out.map((t, i) => {
    const x = rec.get(t)!;
    const res = [...x.results].sort((a, b) => a.week - b.week);
    let streak = "";
    if (res.length) {
      const last = res.at(-1)!.r;
      let n = 0;
      for (let k = res.length - 1; k >= 0 && res[k]!.r === last; k--) n++;
      streak = `${last}${n}`;
    }
    return {
      teamId: t,
      rank: i + 1,
      wins: x.wins,
      losses: x.losses,
      ties: x.ties,
      pct: Math.round(pct(x) * 1000) / 1000,
      pointsFor: r2(x.pf),
      pointsAgainst: r2(x.pa),
      streak,
      gamesBack: ((leader.wins - x.wins) + (x.losses - leader.losses)) / 2,
    };
  });
}
