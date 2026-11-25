/** Maps stat query rows to the stat lines the scoring engine understands. */
import type { StatLine } from "@nhl/stats";

export function skaterStatLine(r: {
  goals: number; assists: number; points: number; plusMinus: number; pim: number; ppg: number; sog: number;
  hits: number; blocks: number; takeaways: number; giveaways: number; toiSeconds: number; cf5v5: number;
}): StatLine {
  return {
    goals: r.goals, assists: r.assists, points: r.points, plusMinus: r.plusMinus, pim: r.pim, ppg: r.ppg, sog: r.sog,
    hits: r.hits, blocks: r.blocks, takeaways: r.takeaways, giveaways: r.giveaways, toiMinutes: r.toiSeconds / 60, cfOnIce5v5: r.cf5v5,
  };
}

/** Goalies score only on goalie stats (see SCORING_SECTIONS). */
export function goalieStatLine(r: { wins: number; losses: number; otl: number; saves: number; goalsAgainst: number; shutouts: number }): StatLine {
  return { wins: r.wins, losses: r.losses, otl: r.otl, saves: r.saves, goalsAgainst: r.goalsAgainst, shutouts: r.shutouts };
}
