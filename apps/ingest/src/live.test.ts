import { describe, expect, it } from "vitest";
import { dailyRefreshDue, easternDate, isInPlay, nextPollDelay } from "./live";

const now = new Date("2026-11-29T23:00:00Z");
const at = (iso: string) => new Date(iso);

describe("nextPollDelay", () => {
  it("polls every minute while a game is live", () => {
    expect(nextPollDelay([{ state: "LIVE", start: at("2026-11-29T22:00:00Z") }, { state: "FUT", start: at("2026-11-30T02:00:00Z") }], now)).toBe(60_000);
    expect(nextPollDelay([{ state: "CRIT", start: null }], now)).toBe(60_000);
  });

  it("treats a game past its start time as in play until the feed says it's over", () => {
    expect(isInPlay({ state: "PRE", start: at("2026-11-29T22:59:00Z") }, now)).toBe(true);
    expect(isInPlay({ state: "FUT", start: at("2026-11-29T23:30:00Z") }, now)).toBe(false);
    expect(isInPlay({ state: "OFF", start: at("2026-11-29T20:00:00Z") }, now)).toBe(false);
    expect(isInPlay({ state: "PPD", start: at("2026-11-29T20:00:00Z") }, now)).toBe(false);
  });

  it("wakes five minutes before the next puck drop", () => {
    expect(nextPollDelay([{ state: "FUT", start: at("2026-11-29T23:20:00Z") }], now)).toBe(15 * 60_000);
  });

  it("sleeps at most 30 minutes and at least a minute", () => {
    expect(nextPollDelay([{ state: "FUT", start: at("2026-11-30T03:00:00Z") }], now)).toBe(30 * 60_000);
    expect(nextPollDelay([], now)).toBe(30 * 60_000);
    expect(nextPollDelay([{ state: "FUT", start: at("2026-11-29T23:02:00Z") }], now)).toBe(60_000);
  });
});

describe("easternDate", () => {
  it("keeps late games on the evening they started", () => {
    expect(easternDate(at("2026-11-30T03:30:00Z"))).toBe("2026-11-29");
    expect(easternDate(at("2026-11-30T15:00:00Z"))).toBe("2026-11-30");
  });
});

describe("dailyRefreshDue", () => {
  it("runs when nothing is on and the last refresh is old enough", () => {
    expect(dailyRefreshDue(null, now, false)).toBe(true);
    expect(dailyRefreshDue(at("2026-11-29T10:00:00Z"), now, false)).toBe(true);
    expect(dailyRefreshDue(at("2026-11-29T12:00:00Z"), now, false)).toBe(false);
  });
  it("waits while a game is on", () => {
    expect(dailyRefreshDue(null, now, true)).toBe(false);
  });
});
