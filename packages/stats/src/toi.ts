import type { Shift, Strength } from "./types";
import { strengthFor } from "./strength";

export interface ToiByStrength {
  playerId: number;
  teamId: number;
  strength: Strength;
  seconds: number;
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
  const valid = shifts.filter((s) => s.end > s.start);
  const bounds = [...new Set(valid.flatMap((s) => [s.start, s.end]))].sort((a, b) => a - b);
  const acc = new Map<string, ToiByStrength>();

  for (let i = 0; i < bounds.length - 1; i++) {
    const a = bounds[i]!;
    const b = bounds[i + 1]!;
    const on = valid.filter((s) => s.start <= a && s.end >= b);
    if (on.length === 0) continue;
    const skaters = (team: number) => on.filter((s) => s.teamId === team && !goalieIds.has(s.playerId)).length;
    const goalie = (team: number) => on.some((s) => s.teamId === team && goalieIds.has(s.playerId));
    const situation = {
      homeSkaters: Math.min(skaters(homeTeamId), 6),
      awaySkaters: Math.min(skaters(awayTeamId), 6),
      homeGoalie: goalie(homeTeamId),
      awayGoalie: goalie(awayTeamId),
    };
    for (const s of on) {
      const strength = strengthFor(situation, s.teamId === homeTeamId);
      const key = `${s.playerId}|${strength}`;
      const r = acc.get(key) ?? { playerId: s.playerId, teamId: s.teamId, strength, seconds: 0 };
      r.seconds += b - a;
      acc.set(key, r);
    }
  }
  return [...acc.values()];
}
