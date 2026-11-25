import type { Shift } from "./types";

/**
 * Index of shifts for fast "who was on the ice at time t" lookups.
 * Convention: a player is on ice for an event at t if start < t <= end
 * (players coming on at a stoppage aren't credited with the faceoff-time event).
 */
export class OnIceIndex {
  private byTeam = new Map<number, Shift[]>();

  constructor(shifts: Shift[]) {
    for (const s of shifts) {
      if (s.end <= s.start) continue;
      const list = this.byTeam.get(s.teamId) ?? [];
      list.push(s);
      this.byTeam.set(s.teamId, list);
    }
  }

  onIce(teamId: number, t: number): number[] {
    const list = this.byTeam.get(teamId) ?? [];
    const ids = new Set<number>();
    for (const s of list) if (s.start < t && t <= s.end) ids.add(s.playerId);
    return [...ids];
  }
}
