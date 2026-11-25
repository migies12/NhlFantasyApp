import { describe, expect, it } from "vitest";
import { scoringPlayStats } from "./scoringPlays";

const H = 10, A = 20;
let id = 0;
const sit = (away: number, home: number, awayG = true, homeG = true) => ({ awaySkaters: away, homeSkaters: home, awayGoalie: awayG, homeGoalie: homeG });
const goal = (teamId: number, t: number, scorer: number, assists: number[], s = sit(5, 5), period = 1) =>
  ({ type: "goal" as const, period, t, eventId: ++id, teamId, situation: s, playerId: scorer, secondaryPlayerIds: assists });

describe("scoringPlayStats", () => {
  it("credits power-play and short-handed goals and assists", () => {
    const m = scoringPlayStats([goal(H, 100, 1, [2, 3], sit(4, 5)), goal(A, 200, 21, [22], sit(4, 5))], H, A, 2);
    expect(m.get(1)).toMatchObject({ ppg: 1, ppa: 0 });
    expect(m.get(2)).toMatchObject({ ppa: 1 });
    expect(m.get(21)).toMatchObject({ shg: 1 });
    expect(m.get(22)).toMatchObject({ sha: 1 });
  });
  it("an extra attacker with the goalie pulled is not a power play", () => {
    const m = scoringPlayStats([goal(H, 100, 1, [], sit(5, 6, true, false))], H, A, 2);
    expect(m.get(1)?.ppg).toBe(0);
  });
  it("game-winning goal = the winner's goal that broke the loser's total", () => {
    const m = scoringPlayStats([goal(H, 10, 1, []), goal(A, 20, 21, []), goal(H, 30, 2, []), goal(H, 40, 3, [])], H, A, 2);
    expect(m.get(2)?.gwg).toBe(1);
    expect(m.get(3)?.gwg ?? 0).toBe(0);
  });
  it("shootout goals count for nothing and leave no GWG", () => {
    const m = scoringPlayStats([goal(H, 10, 1, []), goal(A, 20, 21, []), goal(H, 3900, 2, [], sit(1, 1), 5)], H, A, 2);
    expect(m.get(2)).toBeUndefined();
    expect([...m.values()].every((l) => l.gwg === 0)).toBe(true);
  });
  it("counts faceoffs won and lost", () => {
    const fo = { type: "faceoff" as const, period: 1, t: 0, eventId: ++id, teamId: H, situation: sit(5, 5), playerId: 1, secondaryPlayerIds: [21] };
    const m = scoringPlayStats([fo, { ...fo, eventId: ++id }], H, A, 2);
    expect(m.get(1)?.fow).toBe(2);
    expect(m.get(21)?.fol).toBe(2);
  });
});
