import { describe, expect, it } from "vitest";
import { clockLabel, shareLeft, type GameClockInfo } from "./liveGame";

const c = (o: Partial<GameClockInfo>): GameClockInfo => ({ period: 1, periodType: "REG", clock: "20:00", secondsRemaining: 1200, inIntermission: false, ...o });

describe("clockLabel", () => {
  it("names the period and the time left", () => {
    expect(clockLabel(c({ period: 2, clock: "12:34", secondsRemaining: 754 }))).toBe("2nd 12:34");
    expect(clockLabel(c({ period: 3, clock: "05:07", secondsRemaining: 307 }))).toBe("3rd 5:07");
  });
  it("shows intermissions and the end of a period", () => {
    expect(clockLabel(c({ period: 1, inIntermission: true }))).toBe("End of 1st");
    expect(clockLabel(c({ period: 3, clock: "00:00", secondsRemaining: 0 }))).toBe("End of 3rd");
  });
  it("handles overtime and shootouts", () => {
    expect(clockLabel(c({ period: 4, periodType: "OT", clock: "03:12", secondsRemaining: 192 }))).toBe("OT 3:12");
    expect(clockLabel(c({ period: 5, periodType: "SO" }))).toBe("Shootout");
    expect(clockLabel(c({ period: 5, periodType: "OT", clock: "10:00" }), 3)).toBe("2OT 10:00");
  });
  it("is null without a clock", () => {
    expect(clockLabel(null)).toBeNull();
    expect(clockLabel(c({ period: null }))).toBeNull();
  });
});

describe("shareLeft", () => {
  it("is the share of regulation still to play", () => {
    expect(shareLeft(c({ period: 1, secondsRemaining: 1200 }))).toBe(1);
    expect(shareLeft(c({ period: 2, secondsRemaining: 600 }))).toBe(0.5);
    expect(shareLeft(c({ period: 1, inIntermission: true }))).toBeCloseTo(2 / 3);
    expect(shareLeft(c({ period: 3, secondsRemaining: 0 }))).toBe(0);
  });
  it("counts overtime and unknown clocks as nothing left", () => {
    expect(shareLeft(c({ period: 4, periodType: "OT", secondsRemaining: 200 }))).toBe(0);
    expect(shareLeft(null)).toBe(0);
  });
});
