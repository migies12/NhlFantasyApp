import { describe, expect, it, vi } from "vitest";
import { NhlApiError, NhlClient } from "./client";
import { clockToSeconds, gameSeconds, seasonForDate } from "./time";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("NhlClient", () => {
  it("with cache, asks once per URL until the cache is cleared", async () => {
    const fetchImpl = vi.fn().mockImplementation(async () => json({ games: [] }));
    const c = new NhlClient({ fetchImpl, minIntervalMs: 0, cache: true });
    await c.score("2026-11-29");
    await c.score("2026-11-29");
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    c.clearCache();
    await c.score("2026-11-29");
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("retries 5xx then succeeds", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(json({}, 503))
      .mockResolvedValueOnce(json({ standings: [] }));
    const c = new NhlClient({ fetchImpl, minIntervalMs: 0 });
    await expect(c.standings()).resolves.toEqual({ standings: [] });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("does not retry 404", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(json({}, 404));
    const c = new NhlClient({ fetchImpl, minIntervalMs: 0 });
    await expect(c.boxscore(1)).rejects.toBeInstanceOf(NhlApiError);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("builds the shift chart URL", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(json({ data: [], total: 0 }));
    await new NhlClient({ fetchImpl, minIntervalMs: 0 }).shifts(2025020001);
    expect(fetchImpl.mock.calls[0]![0]).toBe(
      "https://api.nhle.com/stats/rest/en/shiftcharts?cayenneExp=gameId=2025020001",
    );
  });
});

describe("time helpers", () => {
  it("parses clocks", () => {
    expect(clockToSeconds("12:34")).toBe(754);
    expect(gameSeconds(2, "00:10")).toBe(1210);
  });
  it("derives season ids", () => {
    expect(seasonForDate(new Date("2026-11-25"))).toBe(20262027);
    expect(seasonForDate(new Date("2027-04-01"))).toBe(20262027);
  });
});
