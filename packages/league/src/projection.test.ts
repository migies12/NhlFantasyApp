import { describe, expect, it } from "vitest";
import { projectMatchup } from "./projection";

describe("projectMatchup", () => {
  it("adds expected points for games left", () => {
    const r = projectMatchup({ current: 50, remaining: [3, 2] }, { current: 60, remaining: [] });
    expect(r.projected).toEqual([55, 60]);
    expect(r.winChance).toBeLessThan(0.5);
    expect(r.winChance).toBeGreaterThan(0.1);
  });
  it("is certain once every game is played", () => {
    expect(projectMatchup({ current: 61, remaining: [] }, { current: 60, remaining: [] }).winChance).toBe(1);
    expect(projectMatchup({ current: 60, remaining: [] }, { current: 60, remaining: [] }).winChance).toBe(0.5);
  });
  it("a big lead with few games left is nearly safe", () => {
    expect(projectMatchup({ current: 120, remaining: [2] }, { current: 80, remaining: [2, 2, 2] }).winChance).toBeGreaterThan(0.95);
  });
});
