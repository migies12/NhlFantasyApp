import { iceSegments } from "./toi";
import type { Shift } from "./types";

/**
 * Special-teams units (PP1/PP2/PK1/PK2) inferred from who actually played together
 * on the power play and penalty kill in a team's recent games.
 * This describes recent usage, not tonight's announced lineup.
 */

export type UnitKind = "PP" | "PK";

export interface UnitGame {
  homeTeamId: number;
  awayTeamId: number;
  shifts: Shift[];
}

export interface UnitAssignment {
  playerId: number;
  kind: UnitKind;
  unit: 1 | 2;
  /** that player's PP (or PK) seconds per game over the games considered */
  secondsPerGame: number;
}

export interface SpecialTeamsUsage {
  /** total PP / PK seconds per player */
  seconds: Record<UnitKind, Map<number, number>>;
  /** seconds per exact group of skaters at 5v4 (PP) or 4v5 (PK), keyed by sorted ids */
  groups: Record<UnitKind, Map<string, number>>;
  games: number;
}

/** Ignore players with less than this much special-teams time over the sample. */
const MIN_SECONDS = 30;

export function specialTeamsUsage(games: UnitGame[], teamId: number, goalieIds: Set<number>): SpecialTeamsUsage {
  const seconds = { PP: new Map<number, number>(), PK: new Map<number, number>() };
  const groups = { PP: new Map<string, number>(), PK: new Map<string, number>() };
  const add = <K>(m: Map<K, number>, k: K, v: number) => m.set(k, (m.get(k) ?? 0) + v);

  for (const g of games) {
    const isHome = g.homeTeamId === teamId;
    for (const seg of iceSegments(g.shifts, g.homeTeamId, g.awayTeamId, goalieIds)) {
      const s = seg.situation;
      // Only count with both goalies in: pulled-goalie 6v5 is not a power play.
      if (!s.homeGoalie || !s.awayGoalie) continue;
      const own = isHome ? s.homeSkaters : s.awaySkaters;
      const opp = isHome ? s.awaySkaters : s.homeSkaters;
      if (own === opp) continue;
      const kind: UnitKind = own > opp ? "PP" : "PK";
      const len = seg.to - seg.from;
      const skaters = seg.on.filter((x) => x.teamId === teamId && !goalieIds.has(x.playerId)).map((x) => x.playerId);
      for (const p of skaters) add(seconds[kind], p, len);
      const standard = kind === "PP" ? own === 5 && opp === 4 : own === 4 && opp === 5;
      if (standard) add(groups[kind], [...skaters].sort((a, b) => a - b).join(","), len);
    }
  }
  return { seconds, groups, games: games.length };
}

const byTimeDesc = (m: Map<number, number>, ids: Iterable<number>) =>
  [...ids].filter((id) => (m.get(id) ?? 0) >= MIN_SECONDS).sort((a, b) => (m.get(b) ?? 0) - (m.get(a) ?? 0));

/**
 * PP1 is the five-man group that played the most 5-on-4 time; PP2 is the five
 * remaining players with the most PP time. Penalty-kill units rotate forward pairs
 * and defence pairs separately, so PK1 = the two forwards and two defencemen with
 * the most PK time, PK2 = the next two of each.
 */
export function assignUnits(usage: SpecialTeamsUsage, positions: Map<number, string>): UnitAssignment[] {
  const out: UnitAssignment[] = [];
  const perGame = (kind: UnitKind, id: number) => (usage.seconds[kind].get(id) ?? 0) / Math.max(usage.games, 1);
  const push = (kind: UnitKind, unit: 1 | 2, ids: number[]) =>
    ids.forEach((playerId) => out.push({ playerId, kind, unit, secondsPerGame: perGame(kind, playerId) }));

  // Power play
  const pp = usage.seconds.PP;
  const [topGroup] = [...usage.groups.PP.entries()].sort((a, b) => b[1] - a[1]);
  const pp1 =
    topGroup && topGroup[1] >= MIN_SECONDS
      ? topGroup[0].split(",").map(Number)
      : byTimeDesc(pp, pp.keys()).slice(0, 5);
  const pp2 = byTimeDesc(pp, pp.keys()).filter((id) => !pp1.includes(id)).slice(0, 5);
  push("PP", 1, pp1);
  push("PP", 2, pp2);

  // Penalty kill
  const pk = usage.seconds.PK;
  const ranked = byTimeDesc(pk, pk.keys());
  const isD = (id: number) => positions.get(id) === "D";
  const fwds = ranked.filter((id) => !isD(id));
  const dmen = ranked.filter(isD);
  push("PK", 1, [...fwds.slice(0, 2), ...dmen.slice(0, 2)]);
  push("PK", 2, [...fwds.slice(2, 4), ...dmen.slice(2, 4)]);
  return out;
}
