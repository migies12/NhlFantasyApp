import type { StatLine } from "@nhl/stats";

/** Maps a row of `skaterSeasonTable` to the stat line the scoring engine understands. */
export function skaterLine(r: {
  goals: number; assists: number; points: number; plusMinus: number; pim: number; ppg: number; sog: number;
  hits: number; blocks: number; takeaways: number; giveaways: number; toiSeconds: number; cf5v5: number;
}): StatLine {
  return {
    goals: r.goals, assists: r.assists, points: r.points, plusMinus: r.plusMinus, pim: r.pim, ppg: r.ppg, sog: r.sog,
    hits: r.hits, blocks: r.blocks, takeaways: r.takeaways, giveaways: r.giveaways, toiMinutes: r.toiSeconds / 60, cfOnIce5v5: r.cf5v5,
  };
}
