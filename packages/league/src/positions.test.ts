import { describe, expect, it } from "vitest";
import { placePlayers } from "./draft";
import { eligibleSlots, optimizeDay, validateLineup } from "./lineup";
import { eligibilityFrom, playsPosition, positionLabel, positionsOf } from "./positions";


describe("position strings", () => {
  it("parses and labels multi-position players", () => {
    expect(positionsOf("L/C")).toEqual(["L", "C"]);
    expect(positionsOf("C/RW")).toEqual(["C", "R"]);
    expect(positionsOf("")).toEqual(["C"]);
    expect(positionLabel("L/C")).toBe("LW/C");
    expect(playsPosition("L/C", "C")).toBe(true);
    expect(playsPosition("L", "C")).toBe(false);
  });

  it("gives every eligible slot", () => {
    expect(eligibleSlots("L/C")).toEqual(["LW", "C", "UTIL", "BN", "IR"]);
    expect(eligibleSlots("G")).toEqual(["G", "BN", "IR"]);
  });
});

describe("eligibilityFrom", () => {
  const base = { shoots: "L", games: 20, centerGames: 0, wingGames: 0 };
  it("adds C for a winger who takes faceoffs most games", () => {
    expect(eligibilityFrom({ ...base, listed: "R", centerGames: 12 })).toBe("R/C");
    expect(eligibilityFrom({ ...base, listed: "R", centerGames: 6 })).toBe("R");
  });
  it("adds the shooting-side wing for a center who rarely takes faceoffs", () => {
    expect(eligibilityFrom({ ...base, listed: "C", wingGames: 18 })).toBe("C/L");
    expect(eligibilityFrom({ ...base, listed: "C", shoots: "R", wingGames: 18 })).toBe("C/R");
  });
  it("needs enough games and leaves D and G alone", () => {
    expect(eligibilityFrom({ ...base, listed: "C", games: 3, wingGames: 3 })).toBe("C");
    expect(eligibilityFrom({ ...base, listed: "D", wingGames: 20 })).toBe("D");
  });
});

describe("placing multi-position players", () => {
  const roster = { C: 1, LW: 1, RW: 0, D: 0, G: 0, UTIL: 0, BN: 0, IR: 0 };
  it("moves a dual player to his other slot so a later one fits", () => {
    // L/C drafted first takes C, then a pure C arrives: L/C slides to LW.
    expect(placePlayers(roster, ["L/C", "C"]).placed).toEqual(["LW", "C"]);
  });
  it("starts the best lineup when a dual player can cover the gap", () => {
    const slots = { ...roster, BN: 2 };
    const players = [{ playerId: 1, position: "C" }, { playerId: 2, position: "C/L" }];
    const next = optimizeDay(players, [], slots, new Set([1, 2]), new Set(), (id) => (id === 2 ? 5 : 1));
    expect(next).toEqual([{ playerId: 1, slot: "C" }, { playerId: 2, slot: "LW" }]);
    expect(() => validateLineup(players, next, slots)).not.toThrow();
  });
});
