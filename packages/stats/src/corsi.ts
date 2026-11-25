import { OnIceIndex } from "./onIce";
import { strengthFor } from "./strength";
import type { GameEvent, Shift, Strength } from "./types";

export interface OnIceShotCounts {
  playerId: number;
  teamId: number;
  strength: Strength;
  cf: number; // Corsi for: all shot attempts (goals, SOG, missed, blocked)
  ca: number;
  ff: number; // Fenwick: unblocked attempts
  fa: number;
  sf: number; // shots on goal incl. goals
  sa: number;
  gf: number;
  ga: number;
}

const ATTEMPTS = new Set(["goal", "shot-on-goal", "missed-shot", "blocked-shot"]);

/**
 * On-ice shot-attempt counts per player per strength state.
 * Strength comes from the event's situationCode, from each player's team point of view.
 */
export function onIceShotCounts(events: GameEvent[], shifts: Shift[], goalieIds: Set<number>): OnIceShotCounts[] {
  const idx = new OnIceIndex(shifts);
  const acc = new Map<string, OnIceShotCounts>();
  const row = (playerId: number, teamId: number, strength: Strength) => {
    const key = `${playerId}|${strength}`;
    let r = acc.get(key);
    if (!r) {
      r = { playerId, teamId, strength, cf: 0, ca: 0, ff: 0, fa: 0, sf: 0, sa: 0, gf: 0, ga: 0 };
      acc.set(key, r);
    }
    return r;
  };

  for (const e of events) {
    if (!ATTEMPTS.has(e.type) || e.teamId == null || !e.situation) continue;
    const shootingTeam = e.teamId;
    const defendingTeam = shootingTeam === e.homeTeamId ? e.awayTeamId : e.homeTeamId;
    const blocked = e.type === "blocked-shot";
    const onNet = e.type === "goal" || e.type === "shot-on-goal";
    const goal = e.type === "goal";

    for (const [teamId, isFor] of [
      [shootingTeam, true],
      [defendingTeam, false],
    ] as const) {
      const strength = strengthFor(e.situation, teamId === e.homeTeamId);
      for (const pid of idx.onIce(teamId, e.t)) {
        if (goalieIds.has(pid)) continue;
        const r = row(pid, teamId, strength);
        if (isFor) {
          r.cf++;
          if (!blocked) r.ff++;
          if (onNet) r.sf++;
          if (goal) r.gf++;
        } else {
          r.ca++;
          if (!blocked) r.fa++;
          if (onNet) r.sa++;
          if (goal) r.ga++;
        }
      }
    }
  }
  return [...acc.values()];
}

export const pct = (f: number, a: number) => (f + a === 0 ? null : f / (f + a));

/** PDO = on-ice shooting % + on-ice save %, as a number around 1.000 */
export function pdo(r: Pick<OnIceShotCounts, "gf" | "ga" | "sf" | "sa">): number | null {
  if (r.sf === 0 || r.sa === 0) return null;
  return r.gf / r.sf + (1 - r.ga / r.sa);
}
