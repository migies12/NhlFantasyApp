import { describe, expect, it } from "vitest";
import { planWeek, type PlannerPlayer } from "./planner";
import type { RosterSlots } from "./settings";

const slots: RosterSlots = { C: 1, LW: 0, RW: 0, D: 1, UTIL: 0, G: 0, BN: 2, IR: 1 };
const p = (playerId: number, position: string, nhlTeamId: number, slot: PlannerPlayer["slot"] = "BN"): PlannerPlayer => ({ playerId, position, nhlTeamId, slot });

describe("planWeek", () => {
  const roster = [p(1, "C", 10, "C"), p(2, "C", 20), p(3, "D", 10, "D"), p(4, "C", 30, "IR")];
  const teamsPlaying = new Map([
    ["2026-11-23", new Set([10, 11, 20, 21])], // past
    ["2026-11-24", new Set([10, 11, 20, 21])], // both centres play: one is benched
    ["2026-11-25", new Set([20, 21, 30, 31])], // only player 2 (IR player 4 doesn't count)
  ]);
  const plan = planWeek({ days: ["2026-11-23", "2026-11-24", "2026-11-25"], today: "2026-11-24", roster, slots, teamsPlaying, value: (id) => (id === 1 ? 3 : 2) });

  it("counts remaining games and the starts the slots allow", () => {
    expect(plan.gamesLeft.get(1)).toBe(1);
    expect(plan.gamesLeft.get(2)).toBe(2);
    expect(plan.gamesLeft.has(4)).toBe(false);
    expect(plan.days[1]).toMatchObject({ starts: [1, 3], benched: [2] });
    expect(plan.totals).toEqual({ gamesLeft: 4, starts: 3, benched: 1, projected: 3 + 2 + 2 });
  });

  it("marks past days and light nights", () => {
    expect(plan.days[0]!.past).toBe(true);
    expect(plan.days[1]).toMatchObject({ nhlGames: 2, light: true });
  });
});
