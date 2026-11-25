import { describe, expect, it } from "vitest";
import { dailyFaceoffUrl } from "./dailyfaceoff";

describe("dailyFaceoffUrl", () => {
  it("builds DailyFaceoff slugs from team names", () => {
    expect(dailyFaceoffUrl("Edmonton Oilers")).toBe("https://www.dailyfaceoff.com/teams/edmonton-oilers/line-combinations");
    expect(dailyFaceoffUrl("Montréal Canadiens")).toContain("/teams/montreal-canadiens/");
    expect(dailyFaceoffUrl("St. Louis Blues")).toContain("/teams/st-louis-blues/");
    expect(dailyFaceoffUrl("Utah Mammoth")).toContain("/teams/utah-mammoth/");
  });
});
