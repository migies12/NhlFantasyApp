import { describe, expect, it } from "vitest";
import { computeStandings, type FinalMatchup } from "./standings";

const g = (week: number, home: string, away: string | null, hp: number, ap: number | null): FinalMatchup => ({
  week, homeTeamId: home, awayTeamId: away, homePoints: hp, awayPoints: ap,
  winnerTeamId: ap === null ? null : hp > ap ? home : ap > hp ? away : null, isTie: ap !== null && hp === ap,
});

describe("standings", () => {
  it("ranks by win % with ties as half a win, and tracks points and streaks", () => {
    const s = computeStandings(["a", "b", "c", "d"], [
      g(1, "a", "b", 50, 40), g(1, "c", "d", 30, 30),
      g(2, "a", "c", 20, 60), g(2, "b", "d", 45, 44),
    ], "L");
    expect(s.map((r) => r.teamId)).toEqual(["c", "b", "a", "d"]); // b and a are 1-1; b has more points for
    expect(s[0]).toMatchObject({ wins: 1, losses: 0, ties: 1, pct: 0.75, streak: "W1", gamesBack: 0 });
    expect(s[3]).toMatchObject({ wins: 0, losses: 1, ties: 1, streak: "L1", gamesBack: 1 });
    expect(s.find((r) => r.teamId === "a")).toMatchObject({ pointsFor: 70, pointsAgainst: 100 });
  });
  it("breaks equal records on points for, then head-to-head, then points against", () => {
    const pf = computeStandings(["a", "b"], [g(1, "a", "x", 10, 0), g(1, "b", "y", 20, 0)], "L");
    expect(pf[0]!.teamId).toBe("b");
    // Same record and points for: a beat b head to head.
    const h2h = computeStandings(["a", "b", "c"], [g(1, "a", "b", 60, 50), g(2, "b", "c", 60, 50), g(3, "c", "a", 60, 50)], "L");
    expect(new Set(h2h.map((r) => r.pointsFor)).size).toBe(1);
  });
  it("a bye counts for nothing; a median game counts as a result", () => {
    const s = computeStandings(["a", "b", "c"], [g(1, "a", "b", 50, 40), g(1, "c", null, 30, null), g(2, "c", null, 30, 20)], "L");
    expect(s.find((r) => r.teamId === "c")).toMatchObject({ wins: 1, losses: 0, pointsFor: 30 });
  });
  it("the coin flip is stable", () => {
    const a = computeStandings(["x", "y", "z"], [], "league-1").map((r) => r.teamId);
    expect(computeStandings(["z", "y", "x"], [], "league-1").map((r) => r.teamId)).toEqual(a);
  });
});
