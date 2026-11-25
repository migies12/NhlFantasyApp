/**
 * Per-player scoring-play stats the boxscore doesn't give: power-play and short-handed
 * goals and assists, game-winning goals, and faceoffs won and lost. Pure: works from
 * normalized events, so it runs at ingest and for backfills from stored events.
 */
import type { GameEvent } from "./types";

export interface ScoringPlayLine {
  ppg: number;
  ppa: number;
  shg: number;
  sha: number;
  gwg: number;
  fow: number;
  fol: number;
}

type Ev = Pick<GameEvent, "type" | "period" | "teamId" | "situation" | "playerId" | "secondaryPlayerIds" | "t" | "eventId">;

const empty = (): ScoringPlayLine => ({ ppg: 0, ppa: 0, shg: 0, sha: 0, gwg: 0, fow: 0, fol: 0 });

/** Skaters a team really has on the ice: a pulled goalie's extra attacker doesn't make a power play. */
function manpower(e: Ev, isHome: boolean): number | null {
  const s = e.situation;
  if (!s) return null;
  const skaters = isHome ? s.homeSkaters : s.awaySkaters;
  const goalieIn = isHome ? s.homeGoalie : s.awayGoalie;
  return goalieIn ? skaters : skaters - 1;
}

/**
 * @param gameType 2 = regular season (period 5 is the shootout), 3 = playoffs (no shootout).
 * Shootout goals count for nothing here, and a game decided in a shootout has no game-winning goal.
 */
export function scoringPlayStats(events: Ev[], homeTeamId: number, awayTeamId: number, gameType: number): Map<number, ScoringPlayLine> {
  const out = new Map<number, ScoringPlayLine>();
  const line = (id: number) => {
    let l = out.get(id);
    if (!l) out.set(id, (l = empty()));
    return l;
  };
  const isShootout = (e: Ev) => gameType === 2 && e.period >= 5;
  const ordered = [...events].sort((a, b) => a.t - b.t || a.eventId - b.eventId);

  for (const e of ordered) {
    if (e.type === "faceoff" && e.playerId) {
      line(e.playerId).fow++;
      const loser = e.secondaryPlayerIds[0];
      if (loser) line(loser).fol++;
    }
  }

  const goals = ordered.filter((e) => e.type === "goal" && e.teamId && !isShootout(e));
  for (const g of goals) {
    const isHome = g.teamId === homeTeamId;
    const own = manpower(g, isHome);
    const opp = manpower(g, !isHome);
    const pp = own !== null && opp !== null && own > opp;
    const sh = own !== null && opp !== null && own < opp;
    if (g.playerId) {
      if (pp) line(g.playerId).ppg++;
      if (sh) line(g.playerId).shg++;
    }
    for (const a of g.secondaryPlayerIds.slice(0, 2)) {
      if (pp) line(a).ppa++;
      if (sh) line(a).sha++;
    }
  }

  // Game-winning goal: the winner's goal number (loser's total + 1), outside the shootout.
  const home = goals.filter((g) => g.teamId === homeTeamId).length;
  const away = goals.filter((g) => g.teamId === awayTeamId).length;
  if (home !== away) {
    const winner = home > away ? homeTeamId : awayTeamId;
    const loserTotal = Math.min(home, away);
    const gw = goals.filter((g) => g.teamId === winner)[loserTotal];
    if (gw?.playerId) line(gw.playerId).gwg++;
  }
  return out;
}
