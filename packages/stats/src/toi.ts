import type { Shift, Situation, Strength } from "./types";
import { strengthFor } from "./strength";

export interface ToiByStrength {
  playerId: number;
  teamId: number;
  strength: Strength;
  seconds: number;
}

export interface IceSegment {
  /** game seconds, start exclusive */
  from: number;
  to: number;
  on: Shift[];
  situation: Situation;
}

/**
 * Split a game into stretches where nobody changes, with who is on the ice and the
 * resulting skater counts (goalies excluded), reconstructed from shift charts.
 */
export function iceSegments(shifts: Shift[], homeTeamId: number, awayTeamId: number, goalieIds: Set<number>): IceSegment[] {
  const valid = shifts.filter((s) => s.end > s.start);
  const bounds = [...new Set(valid.flatMap((s) => [s.start, s.end]))].sort((a, b) => a - b);
  const out: IceSegment[] = [];
  for (let i = 0; i < bounds.length - 1; i++) {
    const a = bounds[i]!;
    const b = bounds[i + 1]!;
    const on = valid.filter((s) => s.start <= a && s.end >= b);
    if (on.length === 0) continue;
    const skaters = (team: number) => on.filter((s) => s.teamId === team && !goalieIds.has(s.playerId)).length;
    const goalie = (team: number) => on.some((s) => s.teamId === team && goalieIds.has(s.playerId));
    out.push({
      from: a,
      to: b,
      on,
      situation: {
        homeSkaters: Math.min(skaters(homeTeamId), 6),
        awaySkaters: Math.min(skaters(awayTeamId), 6),
        homeGoalie: goalie(homeTeamId),
        awayGoalie: goalie(awayTeamId),
      },
    });
  }
  return out;
}

/**
 * Time on ice per strength state, reconstructed from shift charts.
 * Skater counts come from who is actually on the ice (goalies excluded),
 * so it works even where the play-by-play has gaps.
 */
export function toiByStrength(
  shifts: Shift[],
  homeTeamId: number,
  awayTeamId: number,
  goalieIds: Set<number>,
): ToiByStrength[] {
  const acc = new Map<string, ToiByStrength>();
  for (const seg of iceSegments(shifts, homeTeamId, awayTeamId, goalieIds)) {
    for (const s of seg.on) {
      const strength = strengthFor(seg.situation, s.teamId === homeTeamId);
      const key = `${s.playerId}|${strength}`;
      const r = acc.get(key) ?? { playerId: s.playerId, teamId: s.teamId, strength, seconds: 0 };
      r.seconds += seg.to - seg.from;
      acc.set(key, r);
    }
  }
  return [...acc.values()];
}
