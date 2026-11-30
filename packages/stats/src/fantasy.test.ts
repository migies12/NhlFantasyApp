import { describe, expect, it } from "vitest";
import { fantasyPoints, pointsBreakdown } from "./fantasy";

describe("pointsBreakdown", () => {
  const rules = { goals: 3, assists: 2, sog: 0.4, hits: 0.5, plusMinus: 1, toiMinutes: 0.1 };

  it("lists each scored stat the player has, with count × weight", () => {
    const line = { goals: 1, assists: 0, sog: 4, hits: 3, blocks: 2, plusMinus: -1, toiMinutes: 18.5 };
    const b = pointsBreakdown(line, rules);
    expect(b.items).toEqual([
      { stat: "goals", count: 1, weight: 3, points: 3 },
      { stat: "plusMinus", count: -1, weight: 1, points: -1 },
      { stat: "sog", count: 4, weight: 0.4, points: 1.6 },
      { stat: "hits", count: 3, weight: 0.5, points: 1.5 },
      { stat: "toiMinutes", count: 18.5, weight: 0.1, points: 1.85 },
    ]);
    expect(b.total).toBe(fantasyPoints(line, rules));
    expect(b.total).toBe(6.95);
  });

  it("is empty for a line with nothing scored", () => {
    expect(pointsBreakdown({ blocks: 3 }, rules)).toEqual({ items: [], total: 0 });
  });
});
